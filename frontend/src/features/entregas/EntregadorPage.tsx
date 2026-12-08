import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, Icon, LoadingRows, Modal, Radio, useToast } from '@/components/ui';
import { Page } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { services } from '@/services';
import type { MinhasEntregas } from '@/services/contracts/entregas';
import type { EntregaResumo, Periodo } from '@/domain/entregas';
import { ComprovanteModal } from './Comprovante';
import type { PayMethod } from '@/domain/pagamento';
import { brlCentavos } from '@/lib/format';
import { cx } from '@/lib/cx';

const novaChave = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `e-${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** O próprio período do entregador (FIN-046), relido quando algo muda nas entregas. */
function useMinhas() {
  const [dados, setDados] = useState<MinhasEntregas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = useCallback(() => {
    services.entregas
      .minhas()
      .then((m) => (setDados(m), setErro(null)))
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : 'Não foi possível carregar.'));
  }, []);
  useEffect(() => {
    carregar();
    return services.entregas.subscribe(carregar);
  }, [carregar]);
  return { dados, erro, carregar };
}

function Header({ title }: { title: string }) {
  const user = useUser();
  return (
    <header className="flex items-center justify-between">
      <div className="flex flex-col">
        <span className="text-14 text-support">
          {user.name}, {user.roleLabel.toLowerCase()}
        </span>
        <h1 className="m-0 font-display text-26 font-semibold">{title}</h1>
      </div>
    </header>
  );
}

const MEIOS: Array<{ meio: PayMethod; label: string }> = [
  { meio: 'dinheiro', label: 'Dinheiro' },
  { meio: 'pix', label: 'Pix na minha conta' },
  { meio: 'credito', label: 'Cartão de crédito na maquininha' },
  { meio: 'debito', label: 'Cartão de débito na maquininha' },
];

/** Entregador no celular: entregas do período e "Entreguei e recebi". */
export function EntregadorPage() {
  const { dados, erro, carregar } = useMinhas();
  const toast = useToast();
  const [entregando, setEntregando] = useState<EntregaResumo | null>(null);
  const [meio, setMeio] = useState<PayMethod>('dinheiro');

  if (erro) return <Page className="max-w-[640px]"><Header title="Minhas entregas" /><Card className="p-6 text-center text-body">{erro}</Card></Page>;
  if (!dados) return <Page className="max-w-[640px]"><Header title="Minhas entregas" /><LoadingRows rows={3} label="Carregando entregas" /></Page>;

  const mine = dados.periodo?.entregas.filter((d) => d.etapa === 'entrega' || d.etapa === 'concluido') ?? [];
  const allDone = mine.length > 0 && dados.naRua.length === 0;

  const concluir = async (d: EntregaResumo, m: PayMethod | null) => {
    try {
      await services.entregas.concluir(d.id, m ? { chave: novaChave(), meio: m } : null);
      toast.show({ message: `Pedido #${d.numero} entregue.` });
      setEntregando(null);
      carregar();
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível concluir.' });
    }
  };

  return (
    <Page className="max-w-[640px]">
      <Header title="Minhas entregas" />
      {allDone && dados.pendenteTotal > 0 && (
        <div role="status" className="flex flex-col gap-1.5 rounded-16 border border-warn-line bg-warn-surface p-4">
          <strong className="text-16 font-bold">Volte ao restaurante</strong>
          <span className="text-14 text-body">
            Entregue <strong className="text-ink">{brlCentavos(dados.pendenteTotal)}</strong> ao caixa. É o valor dos pedidos; sua remuneração vem no acerto.
          </span>
        </div>
      )}
      {mine.length === 0 && <Card className="p-6 text-center text-body">Nenhuma entrega com você agora.</Card>}
      {mine.map((d) => {
        const open = d.etapa === 'entrega';
        return (
          <Card as="article" radius={18} key={d.id} className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <strong className="text-17 font-bold">#{d.numero}</strong>
              <span className={cx('rounded-full px-2.5 py-[3px] text-12 font-bold', open ? 'bg-chip text-body' : 'bg-ok-bg text-ok-ink')}>{open ? 'A caminho' : 'Entregue'}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-16 font-semibold">{d.cliente}</span>
              <span className="text-body">{d.endereco}</span>
            </div>
            <div className="flex flex-col gap-0.5 rounded-12 bg-bg px-3.5 py-3">
              <span className="text-13 text-support">{d.falta > 0 ? 'Receber do cliente' : 'Já pago'}</span>
              <span className="font-display text-28 leading-[1.1] font-semibold">{brlCentavos(d.falta > 0 ? d.falta : d.total)}</span>
              {/* PED-004: como o cliente combinou pagar, com o troco a levar. */}
              {d.falta > 0 && d.pagamentoCombinado && <span className="mt-1 text-15 font-semibold text-warn-ink">{d.pagamentoCombinado}</span>}
            </div>
            {open && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.endereco)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-12 items-center justify-center gap-2 rounded-12 border border-field bg-surface font-semibold text-ink no-underline"
                  >
                    <Icon name="local" size={18} />
                    Mapa
                  </a>
                  {d.telefone ? (
                    <a href={`tel:${d.telefone}`} className="flex h-12 items-center justify-center gap-2 rounded-12 border border-field bg-surface font-semibold text-ink no-underline">
                      <Icon name="tel" size={18} />
                      Ligar
                    </a>
                  ) : (
                    <button type="button" disabled className="flex h-12 items-center justify-center gap-2 rounded-12 border border-field bg-bg font-semibold text-meta">
                      <Icon name="tel" size={18} />
                      Sem telefone
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => (d.falta > 0 ? (setMeio('dinheiro'), setEntregando(d)) : void concluir(d, null))}
                  className="h-14 rounded-14 border-0 bg-wine text-17 font-semibold text-white"
                >
                  {d.falta > 0 ? `Entreguei e recebi ${brlCentavos(d.falta)}` : 'Entreguei'}
                </button>
              </>
            )}
          </Card>
        );
      })}

      <Modal
        open={!!entregando}
        onClose={() => setEntregando(null)}
        title={entregando ? `Como o cliente pagou ${brlCentavos(entregando.falta)}?` : ''}
        footer={
          <Button variant="primary" className="h-12 w-full" onClick={() => entregando && void concluir(entregando, meio)}>
            Confirmar
          </Button>
        }
      >
        <div role="radiogroup" aria-label="Como o cliente pagou" className="flex flex-col gap-1.5">
          {MEIOS.map((o) => (
            <Radio key={o.meio} name="meio" checked={meio === o.meio} onChange={() => setMeio(o.meio)} className={cx('min-h-14 rounded-12 px-3', meio === o.meio ? 'border-2 border-wine' : 'border border-line')}>
              {o.label}
            </Radio>
          ))}
        </div>
        <p className="m-0 text-13 text-support">Troco ou gorjeta que o cliente deixou com você é seu e não entra aqui.</p>
      </Modal>
    </Page>
  );
}

export function EntregadorAcertoPage() {
  const { dados, erro } = useMinhas();
  const user = useUser();
  const [vendo, setVendo] = useState<Periodo | null>(null);
  if (erro) return <Page className="max-w-[640px]"><Header title="Meu acerto" /><Card className="p-6 text-center text-body">{erro}</Card></Page>;
  if (!dados) return <Page className="max-w-[640px]"><Header title="Meu acerto" /><LoadingRows rows={3} label="Carregando acerto" /></Page>;
  const rem = dados.periodo?.remuneracao;
  const n = dados.periodo?.quantidadeEntregas ?? 0;
  return (
    <Page className="max-w-[640px]">
      <Header title="Meu acerto" />
      <Card as="section" radius={18} className="flex flex-col gap-1 p-[18px]">
        <h2 className="m-0 text-14 font-semibold text-body">Sua remuneração a receber</h2>
        <span className="font-display text-40 leading-[1.05] font-semibold">{brlCentavos(rem?.aPagar ?? 0)}</span>
        <span className="text-14 text-body">
          {rem ? `${n} ${n === 1 ? 'entrega' : 'entregas'} neste período${rem.paga ? `, ${brlCentavos(rem.paga)} já pagos` : ''}. Paga no acerto, à parte do dinheiro dos clientes.` : 'Nenhum período aberto agora.'}
        </span>
      </Card>
      <section className="flex flex-col gap-1 rounded-18 border border-warn-line bg-warn-surface p-[18px]">
        <h2 className="m-0 text-14 font-semibold text-body">Dinheiro dos clientes com você</h2>
        <span className="font-display text-32 leading-[1.1] font-semibold">{brlCentavos(dados.pendenteTotal)}</span>
        <span className="text-14 text-body">
          Deve ser entregue inteiro ao restaurante. Não desconte sua remuneração.
          {dados.pendenteAnterior > 0 ? ` Inclui ${brlCentavos(dados.pendenteAnterior)} de períodos anteriores.` : ''}
        </span>
      </section>
      {dados.fundo > 0 && (
        <Card as="section" radius={18} className="flex flex-col gap-1 p-[18px]">
          <h2 className="m-0 text-14 font-semibold text-body">Fundo de troco com você</h2>
          <span className="font-display text-26 font-semibold">{brlCentavos(dados.fundo)}</span>
          <span className="text-14 text-body">Saiu do caixa para o seu troco. Devolva no acerto.</span>
        </Card>
      )}
      <Card as="section" radius={18} className="flex flex-col px-[18px] py-4">
        <h2 className="m-0 mb-1.5 text-15 font-semibold">Acertos anteriores</h2>
        {dados.anteriores.length === 0 && <span className="text-14 text-meta">Nenhum acerto registrado.</span>}
        {dados.anteriores.map((h) => (
          <button key={h.id} type="button" onClick={() => setVendo(h)} className="flex items-center justify-between border-0 border-t border-line-3 bg-transparent px-0 py-2.5 text-left text-ink">
            <span className="flex flex-col">
              <span className="text-14 font-semibold">{h.encerradoEm ?? h.desde}</span>
              <span className="text-13 text-meta">
                {h.quantidadeEntregas} {h.quantidadeEntregas === 1 ? 'entrega' : 'entregas'}
                {h.justificativa ? `, ${h.justificativa}` : ''}
                {h.pendente > 0 ? `, ${brlCentavos(h.pendente)} pendentes` : ''}
              </span>
            </span>
            <strong className="font-semibold">{brlCentavos(h.remuneracao.paga)}</strong>
          </button>
        ))}
      </Card>
      {vendo && <ComprovanteModal entregador={user.name} periodo={vendo} onClose={() => setVendo(null)} />}
      <Link to="/entregador" className="tap text-14 font-semibold no-underline md:hidden">
        Ver minhas entregas
      </Link>
    </Page>
  );
}
