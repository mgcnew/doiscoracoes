import { useEffect, useState } from 'react';
import { Button, Card, Dot, LoadingRows, Modal, MoneyField, Radio, Segmented, SummaryRow, TextField, useToast } from '@/components/ui';
import { ComprovanteModal } from './Comprovante';
import { useUser } from '@/app/session';
import { tem } from '@/domain/user';
import { Page, PageHeader } from '@/components/layout/Page';
import { services } from '@/services';
import { SITUACAO_LABEL, iniciais, situacao, type EntregaResumo, type Entregador, type Periodo } from '@/domain/entregas';
import type { PayMethod } from '@/domain/pagamento';
import { brlCentavos, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useEntregas } from './useEntregas';
import { useCarregando } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';

const novaChave = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `e-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const centavos = (t: string) => Math.round((parseBRL(t) ?? 0) * 100);
const mensagem = (e: unknown, padrao: string) => (e instanceof Error ? e.message : padrao);
const codigo = (e: unknown) => (e as { codigo?: string }).codigo;

/** Como o cliente pagou na porta (FIN-048): com o entregador ou na maquininha que ele levou. */
const COMO_PAGOU: Array<{ meio: PayMethod; label: string; hint: string }> = [
  { meio: 'dinheiro', label: 'Dinheiro', hint: 'Fica com o entregador até ele devolver' },
  { meio: 'pix', label: 'Pix na conta do entregador', hint: 'Fica pendente até ele repassar' },
  { meio: 'credito', label: 'Cartão de crédito na maquininha', hint: 'Não fica com ele' },
  { meio: 'debito', label: 'Cartão de débito na maquininha', hint: 'Não fica com ele' },
];

type Dialogo =
  | { tipo: 'concluir'; entrega: EntregaResumo }
  | { tipo: 'repasse'; entregador: Entregador }
  | { tipo: 'remuneracao'; entregador: Entregador }
  | { tipo: 'ajuste'; entregador: Entregador }
  | { tipo: 'encerrar'; entregador: Entregador }
  | { tipo: 'fundo'; entregador: Entregador }
  | { tipo: 'endereco'; entrega: EntregaResumo }
  | { tipo: 'comprovantes'; entregador: Entregador }
  | { tipo: 'ciencia'; entregador: Entregador; depois?: { pedidoId: string; numero: number } };

/** Entregas e acerto com os entregadores (artboard desktop 1440), responsivo até o celular. */
/** Até a primeira carga chegar, o esqueleto da tela (e não "nada cadastrado"). */
export function EntregasPage() {
  const carregando = useCarregando(services.entregas);
  return carregando ? <EsqueletoPagina formato="quadro" titulo="Entregas" /> : <EntregasPageConteudo />;
}

function EntregasPageConteudo() {
  const { prontos, entregadores } = useEntregas();
  const toast = useToast();
  const podeEndereco = tem(useUser(), 'ped_criar');
  const [pick, setPick] = useState<Record<string, string>>({});
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);

  const periodoAberto = dialogo && 'entregador' in dialogo ? dialogo.entregador.periodo : null;
  const aDevolver = entregadores.reduce((t, e) => t + e.pendenteTotal, 0);
  const aPagar = entregadores.reduce((t, e) => t + (e.periodo?.remuneracao.aPagar ?? 0), 0);
  const naRua = entregadores.reduce((t, e) => t + e.naRua.length, 0);

  const acao = async (f: () => Promise<void>, ok: string, padrao: string) => {
    try {
      await f();
      toast.show({ message: ok });
      setDialogo(null);
      return true;
    } catch (e) {
      toast.show({ message: mensagem(e, padrao) });
      return false;
    }
  };

  const enviar = async (p: EntregaResumo, e: Entregador) => {
    try {
      await services.entregas.enviar(p.id, e.id);
      toast.show({ message: `Pedido #${p.numero} saiu com ${e.nome}.` });
    } catch (err) {
      if (codigo(err) === 'periodo_com_pendencias') setDialogo({ tipo: 'ciencia', entregador: e, depois: { pedidoId: p.id, numero: p.numero } });
      else toast.show({ message: mensagem(err, 'Não foi possível despachar.') });
    }
  };

  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader
        title="Entregas"
        description="O entregador devolve tudo o que recebeu dos clientes. A remuneração dele é paga à parte, no acerto: uma não desconta a outra."
      />
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(160px, 100%), 1fr))' }}>
        {[
          ['Prontos para sair', String(prontos.length)],
          ['Na rua agora', String(naRua)],
          ['A devolver pelos entregadores', brlCentavos(aDevolver)],
          ['Remuneração a pagar', brlCentavos(aPagar)],
        ].map(([l, v]) => (
          <Card key={l} radius={14} className="flex flex-col gap-0.5 px-4 py-3.5">
            <span className="text-13 text-support">{l}</span>
            <strong className="text-22 font-semibold">{v}</strong>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <Card as="section" radius={18} aria-labelledby="pr-t" className="flex w-full flex-[1_1_320px] flex-col gap-3 p-5">
          <h2 id="pr-t" className="m-0 flex items-center gap-2 text-16 font-semibold">
            <Dot tone="success" className="size-[9px]" />
            Prontos para sair
          </h2>
          {prontos.length === 0 && (
            <p className="m-0 rounded-12 border-[1.5px] border-dashed border-field p-4 text-center text-14 text-meta">Nenhum pedido esperando entregador.</p>
          )}
          {prontos.map((d) => {
            const escolhido = entregadores.find((e) => e.id === pick[d.id]) ?? entregadores[0];
            return (
              <div key={d.id} className="flex flex-col gap-3 rounded-14 border border-line-2 p-3.5">
                <div className="flex justify-between gap-2">
                  <strong className="font-bold">#{d.numero}</strong>
                  <strong className="font-bold">{brlCentavos(d.total)}</strong>
                </div>
                <span className="flex flex-col text-14">
                  <span className="font-semibold">{d.cliente}</span>
                  <span className="text-support">{d.endereco}</span>
                  <span className="text-support">{d.falta > 0 ? `Receber ${brlCentavos(d.falta)} na entrega` : 'Já pago'}</span>
                </span>
                {podeEndereco && (
                  <button type="button" className="tap self-start border-0 bg-transparent p-0 text-14 font-semibold text-wine" onClick={() => setDialogo({ tipo: 'endereco', entrega: d })}>
                    Mudar endereço
                  </button>
                )}
                <div role="radiogroup" aria-label="Entregador" className="flex flex-col gap-1.5">
                  <span className="text-13 font-semibold text-body">Quem leva</span>
                  {entregadores.map((r) => (
                    <Radio
                      key={r.id}
                      name={`rider-${d.id}`}
                      checked={escolhido?.id === r.id}
                      onChange={() => setPick({ ...pick, [d.id]: r.id })}
                      className={cx('rounded-12 px-3 text-15', escolhido?.id === r.id ? 'border-2 border-wine bg-surface' : 'border border-line bg-surface')}
                    >
                      <span className="flex-1">{r.nome}</span>
                      <span className="text-13 text-support">{r.periodo ? `${r.naRua.length} na rua` : 'Sem período aberto'}</span>
                    </Radio>
                  ))}
                </div>
                {escolhido && (
                  <Button variant="primary" className="h-12" onClick={() => void enviar(d, escolhido)}>
                    Enviar com {escolhido.nome}
                  </Button>
                )}
              </div>
            );
          })}
        </Card>

        <section aria-labelledby="rua-t" className="flex min-w-0 flex-[2_1_560px] flex-col gap-3">
          <h2 id="rua-t" className="m-0 flex items-center gap-2 text-16 font-semibold">
            <Dot tone="neutral" className="size-[9px]" />
            Na rua e voltando
          </h2>
          <div className="grid items-start gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))' }}>
            {entregadores.map((r) => {
              const mine = r.periodo?.entregas.filter((x) => x.etapa === 'entrega' || x.etapa === 'concluido') ?? [];
              return (
                <div key={r.id} className="flex flex-col gap-2.5 rounded-18 bg-band p-3.5">
                  <div className="flex items-center gap-2.5 px-0.5">
                    <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-surface text-13 font-bold">
                      {iniciais(r.nome)}
                    </span>
                    <span className="flex flex-1 flex-col">
                      <strong className="font-semibold">{r.nome}</strong>
                      <span className="text-13 text-body">
                        {!r.periodo ? 'Sem período aberto' : r.naRua.length ? `${r.naRua.length} ${r.naRua.length === 1 ? 'entrega na rua' : 'entregas na rua'}` : `No restaurante, desde ${r.periodo.desde}`}
                      </span>
                    </span>
                  </div>
                  {mine.length === 0 && <p className="m-0 rounded-12 bg-surface p-3 text-center text-14 text-support">Sem entregas neste período.</p>}
                  {mine.map((d) => (
                    <div key={d.id} className="flex flex-col gap-2 rounded-14 bg-surface px-3.5 py-3">
                      <div className="flex justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <strong className="font-bold">#{d.numero}</strong>
                          <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold', d.etapa === 'entrega' ? 'bg-chip text-body' : 'bg-ok-bg text-ok-ink')}>
                            {d.etapa === 'entrega' ? 'Na rua' : 'Entregue'}
                          </span>
                        </span>
                        <span className="text-13 text-meta">{d.hora}</span>
                      </div>
                      <span className="text-14">
                        <span className="font-semibold">{d.cliente}</span> <span className="text-support">{d.endereco}</span>
                      </span>
                      <div className="flex flex-col gap-[3px] rounded-10 bg-bg px-3 py-2.5 text-13">
                        <div className="flex justify-between gap-2">
                          <span className="text-body">Total do pedido</span>
                          <span>{brlCentavos(d.total)}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-body">{d.falta > 0 ? 'Receber do cliente' : 'Pagamento'}</span>
                          <strong className="font-bold">{d.falta > 0 ? brlCentavos(d.falta) : 'Quitado'}</strong>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-body">Remuneração da entrega</span>
                          <span>{brlCentavos(d.remuneracao)}</span>
                        </div>
                      </div>
                      {d.etapa === 'entrega' && (
                        <div className="flex flex-wrap gap-2">
                          <Button className="flex-1" onClick={() => setDialogo({ tipo: 'concluir', entrega: d })}>
                            Marcar como entregue
                          </Button>
                          {podeEndereco && (
                            <Button variant="quiet" onClick={() => setDialogo({ tipo: 'endereco', entrega: d })}>
                              Mudar endereço
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                  {r.fundo > 0 && (
                    <p className="m-0 rounded-12 bg-surface px-3.5 py-2.5 text-14 text-body">
                      Fundo de troco com ele: <strong className="text-ink">{brlCentavos(r.fundo)}</strong>
                    </p>
                  )}
                  {r.pendenteTotal > 0 && (
                    <div className="flex flex-col gap-2.5 rounded-14 border border-warn-line bg-warn-surface p-3.5">
                      <span className="text-14 text-body">
                        <strong className="text-ink">{r.nome}</strong> deve <strong className="text-ink">{brlCentavos(r.pendenteTotal)}</strong> de{' '}
                        {r.pendencias.map((p) => `#${p.pedido}`).join(', ')}
                        {r.pendenteAnterior > 0 ? `, ${brlCentavos(r.pendenteAnterior)} de períodos anteriores` : ''}.
                      </span>
                      <Button variant="primary" className="h-12" onClick={() => setDialogo({ tipo: 'repasse', entregador: r })}>
                        Receber de {r.nome}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <Card as="section" radius={18} aria-labelledby="ac-t" className="flex flex-col gap-2 px-4 py-5 md:px-[22px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="ac-t" className="m-0 text-16 font-semibold">
            Acerto com os entregadores
          </h2>
          <span className="text-13 text-support">Encerrar o período não quita o que ficou pendente.</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] border-collapse text-14">
            <thead>
              <tr>
                {['Entregador', 'Entregas', 'Remuneração', 'A pagar', 'A devolver', 'Fundo de troco', 'Situação'].map((h, i) => (
                  <th key={h} scope="col" className={cx('border-b border-line-2 px-2 py-2.5 text-13 font-semibold text-meta', i > 0 && i < 6 ? 'text-right' : 'text-left')}>
                    {h}
                  </th>
                ))}
                <th scope="col" className="relative border-b border-line-2 px-2 py-2.5">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {entregadores.map((r) => {
                const st = situacao(r);
                const rem = r.periodo?.remuneracao;
                return (
                  <tr key={r.id}>
                    <td className="border-b border-line-3 px-2 py-3 font-semibold">{r.nome}</td>
                    <td className="border-b border-line-3 px-2 py-3 text-right">{r.periodo?.quantidadeEntregas ?? 0}</td>
                    <td className="border-b border-line-3 px-2 py-3 text-right">{rem ? brlCentavos(rem.devida) : '—'}</td>
                    <td className="border-b border-line-3 px-2 py-3 text-right font-bold">{rem?.aPagar ? brlCentavos(rem.aPagar) : '—'}</td>
                    <td className="border-b border-line-3 px-2 py-3 text-right">{r.pendenteTotal ? brlCentavos(r.pendenteTotal) : '—'}</td>
                    <td className="border-b border-line-3 px-2 py-3 text-right">{r.fundo ? brlCentavos(r.fundo) : '—'}</td>
                    <td className="border-b border-line-3 px-2 py-3">
                      <span className={cx('inline-flex rounded-full px-2.5 py-[3px] text-13 font-semibold', SITUACAO_LABEL[st].cls)}>{SITUACAO_LABEL[st].label}</span>
                    </td>
                    <td className="border-b border-line-3 p-2">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button size="sm" onClick={() => setDialogo({ tipo: 'fundo', entregador: r })}>
                          Fundo de troco
                        </Button>
                        <Button size="sm" variant="quiet" onClick={() => setDialogo({ tipo: 'comprovantes', entregador: r })}>
                          Comprovantes
                        </Button>
                        {r.periodo ? (
                          <>
                            <Button size="sm" variant="primary" disabled={!rem?.aPagar} onClick={() => setDialogo({ tipo: 'remuneracao', entregador: r })}>
                              Pagar remuneração
                            </Button>
                            <Button size="sm" onClick={() => setDialogo({ tipo: 'ajuste', entregador: r })}>
                              Ajuste
                            </Button>
                            <Button size="sm" disabled={r.naRua.length > 0} onClick={() => setDialogo({ tipo: 'encerrar', entregador: r })}>
                              Encerrar período
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() =>
                              r.pendenteTotal > 0
                                ? setDialogo({ tipo: 'ciencia', entregador: r })
                                : void acao(() => services.entregas.iniciarPeriodo(r.id, false), `Período de ${r.nome} iniciado`, 'Não foi possível iniciar.')
                            }
                          >
                            Iniciar período
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {dialogo?.tipo === 'concluir' && (
        <ConcluirModal entrega={dialogo.entrega} onClose={() => setDialogo(null)} onConfirm={(meio) => acao(() => services.entregas.concluir(dialogo.entrega.id, meio ? { chave: novaChave(), meio } : null), `Pedido #${dialogo.entrega.numero} entregue.`, 'Não foi possível concluir.')} />
      )}
      {dialogo?.tipo === 'repasse' && (
        <RepasseModal entregador={dialogo.entregador} onClose={() => setDialogo(null)} onConfirm={(r) => acao(() => services.entregas.receberRepasse(dialogo.entregador.id, r), `${brlCentavos(r.valor)} recebidos de ${dialogo.entregador.nome}.`, 'Não foi possível registrar.')} />
      )}
      {dialogo?.tipo === 'remuneracao' && periodoAberto && (
        <RemuneracaoModal entregador={dialogo.entregador} periodo={periodoAberto} onClose={() => setDialogo(null)} onConfirm={(p) => acao(() => services.entregas.pagarRemuneracao(periodoAberto.id, p), `Remuneração de ${brlCentavos(p.valor)} paga a ${dialogo.entregador.nome}.`, 'Não foi possível pagar.')} />
      )}
      {dialogo?.tipo === 'ajuste' && periodoAberto && (
        <AjusteModal entregador={dialogo.entregador} onClose={() => setDialogo(null)} onConfirm={(a) => acao(() => services.entregas.ajustarRemuneracao(periodoAberto.id, a), 'Ajuste registrado.', 'Não foi possível ajustar.')} />
      )}
      {dialogo?.tipo === 'encerrar' && periodoAberto && (
        <EncerrarModal entregador={dialogo.entregador} periodo={periodoAberto} onClose={() => setDialogo(null)} onConfirm={(j) => acao(() => services.entregas.encerrarPeriodo(periodoAberto.id, j), `Período de ${dialogo.entregador.nome} encerrado.`, 'Não foi possível encerrar.')} />
      )}
      {dialogo?.tipo === 'fundo' && (
        <FundoModal
          entregador={dialogo.entregador}
          onClose={() => setDialogo(null)}
          onConfirm={(tipo, f) =>
            acao(
              () => (tipo === 'entrega' ? services.entregas.entregarFundo(dialogo.entregador.id, f) : services.entregas.devolverFundo(dialogo.entregador.id, f)),
              tipo === 'entrega' ? `${brlCentavos(f.valor)} de fundo de troco com ${dialogo.entregador.nome}.` : `${dialogo.entregador.nome} devolveu ${brlCentavos(f.valor)} do fundo de troco.`,
              'Não foi possível registrar o fundo.',
            )
          }
        />
      )}
      {dialogo?.tipo === 'endereco' && (
        <EnderecoModal
          entrega={dialogo.entrega}
          onClose={() => setDialogo(null)}
          onConfirm={(e) => acao(() => services.entregas.alterarEndereco(dialogo.entrega.id, e), `Endereço do pedido #${dialogo.entrega.numero} alterado.`, 'Não foi possível mudar o endereço.')}
        />
      )}
      {dialogo?.tipo === 'comprovantes' && <ComprovantesModal entregador={dialogo.entregador} onClose={() => setDialogo(null)} />}
      {dialogo?.tipo === 'ciencia' && (
        <Modal
          open
          onClose={() => setDialogo(null)}
          title={`${dialogo.entregador.nome} tem valor pendente`}
          width={460}
          footer={
            <Button
              variant="primary"
              className="h-12 w-full"
              onClick={() => {
                const { entregador: e, depois } = dialogo;
                void acao(
                  async () => {
                    await services.entregas.iniciarPeriodo(e.id, true);
                    if (depois) await services.entregas.enviar(depois.pedidoId, e.id);
                  },
                  depois ? `Período iniciado. Pedido #${depois.numero} saiu com ${e.nome}.` : `Período de ${e.nome} iniciado.`,
                  'Não foi possível iniciar o período.',
                );
              }}
            >
              Estou ciente, iniciar o período
            </Button>
          }
        >
          <p className="m-0 text-body">
            Ficaram <strong className="text-ink">{brlCentavos(dialogo.entregador.pendenteTotal)}</strong> pendentes de períodos anteriores. O novo período começa com a sua ciência registrada; a pendência continua ligada ao período de origem e não é descontada de nada.
          </p>
        </Modal>
      )}
    </Page>
  );
}

function ConcluirModal({ entrega, onClose, onConfirm }: { entrega: EntregaResumo; onClose: () => void; onConfirm: (meio: PayMethod | null) => Promise<unknown> }) {
  const [meio, setMeio] = useState<PayMethod>('dinheiro');
  const precisa = entrega.falta > 0;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Pedido #${entrega.numero} entregue`}
      width={460}
      footer={
        <Button variant="primary" className="h-12 w-full" onClick={() => void onConfirm(precisa ? meio : null)}>
          {precisa ? `Recebido ${brlCentavos(entrega.falta)}` : 'Confirmar entrega'}
        </Button>
      }
    >
      {precisa ? (
        <div role="radiogroup" aria-label="Como o cliente pagou" className="flex flex-col gap-1.5">
          <span className="text-14 font-semibold">Como o cliente pagou {brlCentavos(entrega.falta)}</span>
          {COMO_PAGOU.map((o) => (
            <Radio key={o.meio} name="como-pagou" checked={meio === o.meio} onChange={() => setMeio(o.meio)} className={cx('min-h-14 rounded-12 px-3 py-2', meio === o.meio ? 'border-2 border-wine' : 'border border-line')}>
              <span className="flex flex-col">
                <span className="font-semibold">{o.label}</span>
                <span className="text-13 text-support">{o.hint}</span>
              </span>
            </Radio>
          ))}
          <span className="text-13 text-support">Se o cliente deixou troco ou gorjeta com o entregador, é dele e não entra aqui.</span>
        </div>
      ) : (
        <p className="m-0 text-body">O pedido já estava pago. Nada fica com o entregador.</p>
      )}
    </Modal>
  );
}

function RepasseModal({ entregador, onClose, onConfirm }: { entregador: Entregador; onClose: () => void; onConfirm: (r: { chave: string; valor: number; meio: 'dinheiro' | 'maquininha' | 'conta'; referencia?: string }) => Promise<unknown> }) {
  const [valor, setValor] = useState(brlInput(entregador.pendenteTotal / 100));
  const [meio, setMeio] = useState<'dinheiro' | 'maquininha' | 'conta'>('dinheiro');
  const [ref, setRef] = useState('');
  const [chave] = useState(novaChave);
  const v = centavos(valor);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Receber de ${entregador.nome}`}
      width={460}
      footer={
        <Button variant="primary" className="h-12 w-full" disabled={v <= 0 || v > entregador.pendenteTotal} onClick={() => void onConfirm({ chave, valor: v, meio, referencia: ref })}>
          {v > entregador.pendenteTotal ? 'Maior que o que ele deve' : `Recebi ${brlCentavos(v)}`}
        </Button>
      }
    >
      <div className="flex flex-col gap-1.5 text-14">
        {entregador.pendencias.map((p) => (
          <SummaryRow key={p.pagamentoId} label={`Pedido #${p.pedido}, ${p.meio === 'pix' ? 'Pix com ele' : 'dinheiro'}${p.anterior ? ', período anterior' : ''}`} value={<span className="font-normal">{brlCentavos(p.pendente)}</span>} />
        ))}
        <SummaryRow strong className="border-t border-line-2 pt-2 [&>strong]:text-18" label="Total que ele deve" value={brlCentavos(entregador.pendenteTotal)} />
      </div>
      <MoneyField label="Valor recebido agora" value={valor} onChange={(e) => setValor(e.target.value)} hint="Pode ser parte; o resto continua pendente nos pedidos mais recentes." />
      <div role="radiogroup" aria-label="Como ele devolveu" className="flex flex-col gap-1.5">
        {(
          [
            ['dinheiro', 'Dinheiro no caixa', 'Entra na gaveta do turno'],
            ['maquininha', 'Pix pela maquininha', 'Não passa pela gaveta'],
            ['conta', 'Pix na conta da casa', 'Não passa pela gaveta'],
          ] as const
        ).map(([m, l, h]) => (
          <Radio key={m} name="repasse" checked={meio === m} onChange={() => setMeio(m)} className={cx('min-h-14 rounded-12 px-3 py-2', meio === m ? 'border-2 border-wine' : 'border border-line')}>
            <span className="flex flex-col">
              <span className="font-semibold">{l}</span>
              <span className="text-13 text-support">{h}</span>
            </span>
          </Radio>
        ))}
      </div>
      {meio !== 'dinheiro' && <TextField label="Referência (opcional)" value={ref} placeholder="Ex.: NSU ou fim do código do Pix" onChange={(e) => setRef(e.target.value)} />}
      <p className="m-0 rounded-12 bg-bg px-3.5 py-3 text-14 text-body">Conte na frente dele. A remuneração não é descontada daqui: ela é paga à parte, no acerto.</p>
    </Modal>
  );
}

function RemuneracaoModal({ entregador, periodo, onClose, onConfirm }: { entregador: Entregador; periodo: Periodo; onClose: () => void; onConfirm: (p: { chave: string; valor: number; meio: 'dinheiro' | 'pix' }) => Promise<unknown> }) {
  const rem = periodo.remuneracao;
  const [valor, setValor] = useState(brlInput(rem.aPagar / 100));
  const [meio, setMeio] = useState<'dinheiro' | 'pix'>('dinheiro');
  const [chave] = useState(novaChave);
  const v = centavos(valor);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Remuneração de ${entregador.nome}`}
      width={460}
      footer={
        <Button variant="primary" className="h-12 w-full" disabled={v <= 0 || v > rem.aPagar} onClick={() => void onConfirm({ chave, valor: v, meio })}>
          Pagar {brlCentavos(v)}
        </Button>
      }
    >
      <div className="flex flex-col gap-1.5 text-14">
        <SummaryRow label={`${periodo.quantidadeEntregas} entregas, pela taxa calculada`} value={<span className="font-normal">{brlCentavos(rem.entregas)}</span>} />
        {rem.ajustes.map((a, i) => (
          <SummaryRow key={i} label={`Ajuste: ${a.motivo}`} value={<span className="font-normal">{brlCentavos(a.valor)}</span>} />
        ))}
        {rem.paga > 0 && <SummaryRow label="Já pago" value={<span className="font-normal">− {brlCentavos(rem.paga)}</span>} />}
        <SummaryRow strong className="border-t border-line-2 pt-2 [&>strong]:text-18" label="A pagar" value={brlCentavos(rem.aPagar)} />
      </div>
      <MoneyField label="Valor pago agora" value={valor} onChange={(e) => setValor(e.target.value)} />
      <div role="radiogroup" aria-label="Como vai pagar" className="flex flex-col gap-1.5">
        {(
          [
            ['dinheiro', 'Dinheiro do caixa', 'Sai da gaveta do turno'],
            ['pix', 'Pix', 'Pago pela conta do restaurante'],
          ] as const
        ).map(([m, l, h]) => (
          <Radio key={m} name="payway" checked={meio === m} onChange={() => setMeio(m)} className={cx('min-h-14 rounded-12 px-3 py-2', meio === m ? 'border-2 border-wine' : 'border border-line')}>
            <span className="flex flex-col">
              <span className="font-semibold">{l}</span>
              <span className="text-13 text-support">{h}</span>
            </span>
          </Radio>
        ))}
      </div>
      {entregador.pendenteTotal > 0 && (
        <p className="m-0 rounded-12 bg-warn-bg px-3.5 py-3 text-14 text-warn-ink">
          {entregador.nome} ainda deve {brlCentavos(entregador.pendenteTotal)}. Isso não é descontado da remuneração: receba à parte.
        </p>
      )}
    </Modal>
  );
}

function AjusteModal({ entregador, onClose, onConfirm }: { entregador: Entregador; onClose: () => void; onConfirm: (a: { valor: number; motivo: string }) => Promise<unknown> }) {
  const [valor, setValor] = useState('');
  const [sinal, setSinal] = useState<1 | -1>(1);
  const [motivo, setMotivo] = useState('');
  const v = centavos(valor) * sinal;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Ajuste na remuneração de ${entregador.nome}`}
      width={460}
      footer={
        <Button variant="primary" className="h-12 w-full" disabled={!v || !motivo.trim()} onClick={() => void onConfirm({ valor: v, motivo: motivo.trim() })}>
          Registrar ajuste
        </Button>
      }
    >
      <p className="m-0 text-body">Para entrega frustrada ou correção. Fica no histórico com o motivo; nada é apagado.</p>
      <div role="radiogroup" aria-label="Tipo de ajuste" className="flex gap-2">
        <Radio name="sinal" checked={sinal === 1} onChange={() => setSinal(1)} className="flex-1 rounded-12 border border-line px-3">
          Acrescentar
        </Radio>
        <Radio name="sinal" checked={sinal === -1} onChange={() => setSinal(-1)} className="flex-1 rounded-12 border border-line px-3">
          Descontar
        </Radio>
      </div>
      <MoneyField label="Valor" value={valor} placeholder="0,00" onChange={(e) => setValor(e.target.value)} />
      <TextField label="Motivo" value={motivo} placeholder="Ex.: #1047 cliente ausente, metade da taxa" onChange={(e) => setMotivo(e.target.value)} />
    </Modal>
  );
}

function EncerrarModal({ entregador, periodo: p, onClose, onConfirm }: { entregador: Entregador; periodo: Periodo; onClose: () => void; onConfirm: (justificativa: string | null) => Promise<unknown> }) {
  const [just, setJust] = useState('');
  const precisa = p.pendente > 0 || entregador.fundo > 0;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Encerrar o período de ${entregador.nome}`}
      width={460}
      footer={
        <Button variant="primary" className="h-12 w-full" disabled={precisa && !just.trim()} onClick={() => void onConfirm(just.trim() || null)}>
          Encerrar período
        </Button>
      }
    >
      <div className="flex flex-col gap-1.5 text-14">
        <SummaryRow label="Entregas concluídas" value={String(p.quantidadeEntregas)} />
        <SummaryRow label="Remuneração paga" value={`${brlCentavos(p.remuneracao.paga)} de ${brlCentavos(p.remuneracao.devida)}`} />
        <SummaryRow label="Ainda a devolver deste período" value={brlCentavos(p.pendente)} />
        {entregador.fundo > 0 && <SummaryRow label="Fundo de troco que não voltou" value={brlCentavos(entregador.fundo)} />}
      </div>
      {precisa ? (
        <TextField label="Por que fica pendente" value={just} placeholder="Ex.: repassa o Pix amanhã cedo" onChange={(e) => setJust(e.target.value)} />
      ) : (
        <p className="m-0 text-body">Nada pendente deste período.</p>
      )}
      <p className="m-0 text-13 text-support">Encerrar não quita: o que ficou pendente continua ligado a este período e aos pedidos.</p>
    </Modal>
  );
}

/** FIN-049: o fundo sai da gaveta do caixa e volta no acerto; o que não volta fica com ele. */
function FundoModal({ entregador, onClose, onConfirm }: { entregador: Entregador; onClose: () => void; onConfirm: (tipo: 'entrega' | 'devolucao', f: { chave: string; valor: number }) => Promise<unknown> }) {
  const [tipo, setTipo] = useState<'entrega' | 'devolucao'>(entregador.fundo > 0 ? 'devolucao' : 'entrega');
  const [valor, setValor] = useState(entregador.fundo > 0 ? brlInput(entregador.fundo / 100) : '');
  const [chave, setChave] = useState(novaChave);
  const v = centavos(valor);
  const demais = tipo === 'devolucao' && v > entregador.fundo;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Fundo de troco de ${entregador.nome}`}
      width={460}
      footer={
        <Button variant="primary" className="h-12 w-full" disabled={v <= 0 || demais} onClick={() => void onConfirm(tipo, { chave, valor: v })}>
          {demais ? 'Maior que o fundo com ele' : tipo === 'entrega' ? `Entregar ${brlCentavos(v)} da gaveta` : `Recebi ${brlCentavos(v)} de volta`}
        </Button>
      }
    >
      <Segmented
        label="O que fazer"
        value={tipo}
        onChange={(t) => {
          setTipo(t);
          setChave(novaChave());
          setValor(t === 'devolucao' && entregador.fundo > 0 ? brlInput(entregador.fundo / 100) : '');
        }}
        options={[
          { value: 'entrega', label: 'Entregar fundo' },
          { value: 'devolucao', label: 'Receber de volta' },
        ]}
      />
      <SummaryRow label="Com ele agora" value={brlCentavos(entregador.fundo)} />
      <MoneyField label={tipo === 'entrega' ? 'Valor que ele leva' : 'Valor devolvido'} value={valor} placeholder="0,00" onChange={(e) => setValor(e.target.value)} />
      <p className="m-0 rounded-12 bg-bg px-3.5 py-3 text-14 text-body">
        {tipo === 'entrega'
          ? 'Sai da gaveta do caixa aberto. Não é despesa nem remuneração: volta no acerto.'
          : 'Volta para a gaveta. O que faltar continua com ele e aparece no acerto.'}
      </p>
    </Modal>
  );
}

/** FIN-046: o período aberto e os acertos encerrados, para ver e imprimir. */
function ComprovantesModal({ entregador, onClose }: { entregador: Entregador; onClose: () => void }) {
  const [lista, setLista] = useState<Periodo[] | null>(null);
  const [erro, setErro] = useState('');
  const [aberto, setAberto] = useState<Periodo | null>(null);
  useEffect(() => {
    services.entregas.periodos(entregador.id).then(setLista, (e: unknown) => setErro(mensagem(e, 'Não foi possível carregar os acertos.')));
  }, [entregador.id]);
  if (aberto) return <ComprovanteModal entregador={entregador.nome} periodo={aberto} imprimir onClose={() => setAberto(null)} />;
  const todos = [...(entregador.periodo ? [entregador.periodo] : []), ...(lista ?? [])];
  return (
    <Modal open onClose={onClose} title={`Acertos de ${entregador.nome}`} width={480}>
      {erro && <p className="m-0 text-14 text-bad-ink">{erro}</p>}
      {!lista && !erro && <LoadingRows rows={3} label="Carregando acertos" />}
      {lista && todos.length === 0 && <p className="m-0 text-14 text-meta">Nenhum acerto registrado.</p>}
      <div className="flex flex-col">
        {todos.map((p) => (
          <button key={p.id} type="button" onClick={() => setAberto(p)} className="flex min-h-[56px] items-center justify-between gap-3 border-0 border-t border-line-3 bg-transparent px-1 py-2 text-left text-ink hover:bg-hover">
            <span className="flex flex-col">
              <span className="text-14 font-semibold">{p.encerradoEm ? `${p.desde} até ${p.encerradoEm}` : `Em aberto, desde ${p.desde}`}</span>
              <span className="text-13 text-meta">
                {p.quantidadeEntregas} {p.quantidadeEntregas === 1 ? 'entrega' : 'entregas'}
                {p.pendente > 0 ? `, ${brlCentavos(p.pendente)} pendentes` : ''}
              </span>
            </span>
            <strong className="font-semibold">{brlCentavos(p.remuneracao.devida)}</strong>
          </button>
        ))}
      </div>
    </Modal>
  );
}

/**
 * FIN-039: o endereço novo recalcula a taxa pela rota; o desconto na entrega continua. Se o cliente
 * já pagou, a diferença fica a cobrar ou a devolver na conta; a remuneração segue a taxa nova.
 */
function EnderecoModal({ entrega, onClose, onConfirm }: { entrega: EntregaResumo; onClose: () => void; onConfirm: (e: { endereco: string; taxa?: number; motivo?: string }) => Promise<unknown> }) {
  const [endereco, setEndereco] = useState(entrega.endereco);
  const [rota, setRota] = useState<Awaited<ReturnType<typeof services.pedidos.taxaEntrega>> | null>(null);
  const [taxa, setTaxa] = useState('');
  const [motivo, setMotivo] = useState('');
  const consultar = (e: string) => {
    if (e.trim().length < 5) return setRota(null);
    services.pedidos.taxaEntrega(e).then(setRota, () => setRota({ tipo: 'manual', motivo: 'Sem resposta do cálculo da rota' }));
  };
  const manual = rota && rota.tipo !== 'rota';
  const faltaMotivo = rota?.tipo === 'fora_da_area' && !motivo.trim();
  const mudou = endereco.trim() && endereco.trim() !== entrega.endereco;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Mudar o endereço do pedido #${entrega.numero}`}
      width={460}
      footer={
        <Button
          variant="primary"
          className="h-12 w-full"
          disabled={!mudou || !rota || (manual && !taxa.trim()) || faltaMotivo}
          onClick={() => void onConfirm({ endereco: endereco.trim(), ...(manual && { taxa: centavos(taxa), motivo: motivo.trim() }) })}
        >
          Mudar endereço
        </Button>
      }
    >
      <TextField label="Endereço novo" value={endereco} onChange={(e) => (setEndereco(e.target.value), setRota(null))} onBlur={(e) => consultar(e.target.value)} autoFocus />
      <div className="flex flex-col gap-1.5 text-14">
        <SummaryRow label="Taxa cobrada hoje" value={<span className="font-normal">{brlCentavos(entrega.taxaEntrega)}</span>} />
        {rota?.tipo === 'rota' && <SummaryRow label={`Taxa pela rota (${rota.km.toFixed(1).replace('.', ',')} km)`} value={brlCentavos(Math.round(rota.taxa * 100))} />}
      </div>
      {manual && (
        <>
          <span role="note" className="text-13 font-medium text-warn-ink">
            {rota.tipo === 'fora_da_area' ? `Fica a ${rota.km.toFixed(1).replace('.', ',')} km, fora da área. Para entregar assim mesmo, informe a taxa e o motivo.` : `${rota.motivo}. Informe a taxa; fica marcada como manual.`}
          </span>
          <MoneyField label="Taxa de entrega" value={taxa} placeholder="0,00" onChange={(e) => setTaxa(e.target.value)} />
          <TextField label={rota.tipo === 'fora_da_area' ? 'Motivo' : 'Motivo (opcional)'} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </>
      )}
      <p className="m-0 rounded-12 bg-bg px-3.5 py-3 text-14 text-body">
        Se havia desconto na entrega, ele continua. Se o cliente já pagou, a diferença fica a cobrar ou a devolver no Receber pagamento. A remuneração do entregador segue a taxa nova.
      </p>
    </Modal>
  );
}
