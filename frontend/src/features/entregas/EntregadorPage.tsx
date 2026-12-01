import { Link } from 'react-router';
import { Card, Icon, useToast } from '@/components/ui';
import { Page } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { usePending } from '@/hooks/usePending';
import { services } from '@/services';
import { ACERTOS_ANTERIORES, MARCOS, RIDERS } from '@/mocks/entregas';
import { TAXA_ENTREGA, dinheiroDoCliente, entregasDoDia, taxasDoDia, totalEntrega, trocoParaLevar } from '@/domain/entregas';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useEntregas } from './useEntregas';

function useRider() {
  const user = useUser();
  // No protótipo, qualquer entregador sem entregas próprias vê as de Marcos.
  return RIDERS.find((r) => r.id === user.id) ?? MARCOS;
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

/** Entregador no celular: entregas do dia e "Entreguei e recebi". */
export function EntregadorPage() {
  const rider = useRider();
  const { deliveries } = useEntregas();
  const toast = useToast();
  const pending = usePending();
  const mine = deliveries.filter((d) => d.rider === rider.id && d.status !== 'pronto' && d.status !== 'devolvido');
  const cashWith = mine.filter((d) => d.status === 'entregue').reduce((t, d) => t + dinheiroDoCliente(d), 0);
  const allDone = mine.length > 0 && mine.every((d) => d.status === 'entregue');

  return (
    <Page className="max-w-[640px]">
      <Header title="Minhas entregas" />
      {allDone && (
        <div role="status" className="flex flex-col gap-1.5 rounded-16 border border-warn-line bg-warn-surface p-4">
          <strong className="text-16 font-bold">Volte ao restaurante</strong>
          <span className="text-14 text-body">
            Entregue <strong className="text-ink">{brl(cashWith)}</strong> ao caixa. É o valor integral pago pelos clientes; suas taxas vêm no acerto.
          </span>
        </div>
      )}
      {mine.length === 0 && <Card className="p-6 text-center text-body">Nenhuma entrega com você agora.</Card>}
      {mine.map((d) => {
        const open = d.status === 'rua';
        const cash = d.forma === 'dinheiro';
        return (
          <Card as="article" radius={18} key={d.id} className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <strong className="text-17 font-bold">#{d.id}</strong>
              <span className={cx('rounded-full px-2.5 py-[3px] text-12 font-bold', open ? 'bg-chip text-body' : 'bg-ok-bg text-ok-ink')}>{open ? 'A caminho' : 'Entregue'}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-16 font-semibold">{d.cliente}</span>
              <span className="text-body">{d.endereco}</span>
            </div>
            <div className="flex flex-col gap-0.5 rounded-12 bg-bg px-3.5 py-3">
              <span className="text-13 text-support">{cash ? 'Receber em dinheiro' : d.forma === 'pix' ? 'Já pago no Pix' : 'Receber no cartão'}</span>
              <span className="font-display text-28 leading-[1.1] font-semibold">{brl(totalEntrega(d))}</span>
              {cash && d.troco ? (
                <span className="text-14 text-body">
                  Levar troco para {brl(d.troco)}: {brl(trocoParaLevar(d))}
                </span>
              ) : null}
            </div>
            {open && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => pending('Abrir no mapa')} className="flex h-12 items-center justify-center gap-2 rounded-12 border border-field bg-surface font-semibold text-ink">
                    <Icon name="local" size={18} />
                    Mapa
                  </button>
                  <button type="button" onClick={() => pending('Ligar para o cliente')} className="flex h-12 items-center justify-center gap-2 rounded-12 border border-field bg-surface font-semibold text-ink">
                    <Icon name="tel" size={18} />
                    Ligar
                  </button>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await services.entregas.marcarEntregue(d.id);
                    toast.show({ message: `Pedido #${d.id} entregue.` });
                  }}
                  className="h-14 rounded-14 border-0 bg-wine text-17 font-semibold text-white"
                >
                  Entreguei e recebi {brl(totalEntrega(d))}
                </button>
              </>
            )}
          </Card>
        );
      })}
    </Page>
  );
}

export function EntregadorAcertoPage() {
  const rider = useRider();
  const { deliveries } = useEntregas();
  const n = entregasDoDia(rider, deliveries);
  const cashWith = deliveries.filter((d) => d.rider === rider.id && (d.status === 'rua' || d.status === 'entregue')).reduce((t, d) => t + dinheiroDoCliente(d), 0);
  const hist = ACERTOS_ANTERIORES[rider.id] ?? [];
  return (
    <Page className="max-w-[640px]">
      <Header title="Meu acerto" />
      <Card as="section" radius={18} className="flex flex-col gap-1 p-[18px]">
        <h2 className="m-0 text-14 font-semibold text-body">Suas taxas de hoje</h2>
        <span className="font-display text-40 leading-[1.05] font-semibold">{brl(taxasDoDia(rider, deliveries))}</span>
        <span className="text-14 text-body">
          {n} entregas a {brl(TAXA_ENTREGA)}. Pagas pelo caixa no acerto do fim da noite.
        </span>
      </Card>
      <section className="flex flex-col gap-1 rounded-18 border border-warn-line bg-warn-surface p-[18px]">
        <h2 className="m-0 text-14 font-semibold text-body">Dinheiro dos clientes com você</h2>
        <span className="font-display text-32 leading-[1.1] font-semibold">{brl(cashWith)}</span>
        <span className="text-14 text-body">Deve ser entregue inteiro ao caixa. Não desconte sua taxa.</span>
      </section>
      <Card as="section" radius={18} className="flex flex-col px-[18px] py-4">
        <h2 className="m-0 mb-1.5 text-15 font-semibold">Acertos anteriores</h2>
        {hist.length === 0 && <span className="text-14 text-meta">Nenhum acerto registrado.</span>}
        {hist.map((h) => (
          <div key={h.dia} className="flex items-center justify-between border-t border-line-3 py-2.5">
            <span className="flex flex-col">
              <span className="text-14 font-semibold">{h.dia}</span>
              <span className="text-13 text-meta">{h.info}</span>
            </span>
            <strong className="font-semibold">{brl(h.valor)}</strong>
          </div>
        ))}
      </Card>
      <Link to="/entregador" className="tap text-14 font-semibold no-underline md:hidden">
        Ver minhas entregas
      </Link>
    </Page>
  );
}
