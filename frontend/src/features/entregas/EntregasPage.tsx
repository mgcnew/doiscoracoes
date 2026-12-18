import { useEffect, useState } from 'react';
import { Avatar, Button, Card, Dot, Icon, LoadingRows, Modal, MoneyField, Radio, Segmented, SummaryRow, TextField, useToast, type AvatarTone } from '@/components/ui';
import { ComprovanteModal } from './Comprovante';
import { ConcluirEntregaModal } from './ConcluirEntrega';
import { CobrarNovaTaxa, TrocarEntregadorModal, VoltouModal } from './NaoDeuCerto';
import { useUser } from '@/app/session';
import { tem } from '@/domain/user';
import { Page, PageHeader } from '@/components/layout/Page';
import { services } from '@/services';
import { SITUACAO_LABEL, iniciais, situacao, type EntregaResumo, type Entregador, type Periodo, type Situacao } from '@/domain/entregas';
import { brlCentavos, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useEntregas } from './useEntregas';
import { useCarregando } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import { EnderecoCampos } from '@/components/endereco/EnderecoCampos';
import { imprimirContaAqui } from '../pedidos/contaNoPdv';
import { usePreferenciasDoAparelho } from '@/lib/aparelho';
import { ENDERECO_VAZIO, avisoDaTaxa, faltaNoEndereco, montarEndereco, type CamposEndereco, type PreviaTaxa } from '@/domain/endereco';

const novaChave = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `e-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const centavos = (t: string) => Math.round((parseBRL(t) ?? 0) * 100);
const mensagem = (e: unknown, padrao: string) => (e instanceof Error ? e.message : padrao);
const codigo = (e: unknown) => (e as { codigo?: string }).codigo;


type Dialogo =
  | { tipo: 'entregador'; id: string }
  | { tipo: 'concluir'; entrega: EntregaResumo }
  | { tipo: 'repasse'; entregador: Entregador }
  | { tipo: 'remuneracao'; entregador: Entregador }
  | { tipo: 'ajuste'; entregador: Entregador }
  | { tipo: 'encerrar'; entregador: Entregador }
  | { tipo: 'fundo'; entregador: Entregador }
  | { tipo: 'endereco'; entrega: EntregaResumo }
  | { tipo: 'voltou'; entrega: EntregaResumo; entregador: Entregador }
  | { tipo: 'trocar'; entrega: EntregaResumo; entregador: Entregador }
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
  // ENT-003: nova taxa cobrada do cliente na nova saída, por pedido (0 = não cobra).
  const [novaTaxa, setNovaTaxa] = useState<Record<string, number>>({});
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  // INT-005 (c): no PDV da loja, só o despacho; o "Entregue", a volta e o acerto ficam com o caixa.
  const { modoPdv } = usePreferenciasDoAparelho();
  const cupomDoDespacho = (numero: number) => {
    if (modoPdv) void imprimirContaAqui(numero).catch(() => toast.show({ message: `O cupom do pedido #${numero} não saiu: peça ao caixa para imprimir.` }));
  };

  const periodoAberto = dialogo && 'entregador' in dialogo ? dialogo.entregador.periodo : null;
  const disponiveis = entregadores.filter(e => e.disponivelParaDespacho !== false);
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
      const taxa = p.saiuAntes ? (novaTaxa[p.id] ?? 0) : 0;
      await services.entregas.enviar(p.id, e.id, taxa, modoPdv);
      cupomDoDespacho(p.numero);
      toast.show({ message: `Pedido #${p.numero} saiu com ${e.nome}${taxa ? `, com nova taxa de ${brlCentavos(taxa)}` : ''}.` });
    } catch (err) {
      if (codigo(err) === 'periodo_com_pendencias') setDialogo({ tipo: 'ciencia', entregador: e, depois: { pedidoId: p.id, numero: p.numero } });
      else toast.show({ message: mensagem(err, 'Não foi possível despachar.') });
    }
  };

  // Todas as entregas na rua, de todos os entregadores, numa lista só.
  const naRuaAgora = entregadores.flatMap((r) => r.naRua.map((d) => ({ d, r })));
  const detalhe = dialogo?.tipo === 'entregador' ? entregadores.find((e) => e.id === dialogo.id) : undefined;
  const abrir = (r: Entregador) => setDialogo({ tipo: 'entregador', id: r.id });

  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader
        title="Entregas"
        description={
          modoPdv
            ? 'Despache os pedidos prontos com o entregador. O "Entregue" e o acerto com os entregadores ficam no computador do caixa.'
            : 'O entregador devolve tudo o que recebeu dos clientes. A remuneração dele é paga à parte, no acerto: uma não desconta a outra.'
        }
      />

      {!modoPdv && (
        <>
          <Card as="section" aria-label="Resumo das entregas" className="grid grid-cols-2 divide-line-2 md:grid-cols-4 md:divide-x">
            {[
              ['Prontos para sair', String(prontos.length)],
              ['Na rua agora', String(naRua)],
              ['A devolver pelos entregadores', brlCentavos(aDevolver)],
              ['Remuneração a pagar', brlCentavos(aPagar)],
            ].map(([l, v]) => (
              <div key={l} className="flex flex-col gap-0.5 px-5 py-4">
                <span className="text-13 text-support">{l}</span>
                <strong className="text-22 font-semibold tabular-nums">{v}</strong>
              </div>
            ))}
          </Card>

          <section aria-labelledby="ent-t" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="ent-t" className="m-0 text-16 font-semibold">
                Entregadores
              </h2>
              <span className="text-13 text-support">Toque no entregador para ver as entregas e fazer o acerto.</span>
            </div>
            {entregadores.length === 0 ? (
              <p className="m-0 text-14 text-meta">Nenhum entregador ativo. Cadastre em Funcionários, com o perfil de entregador.</p>
            ) : (
              <ul className="no-scrollbar -mx-4 m-0 flex list-none gap-5 overflow-x-auto px-4 py-1 md:mx-0 md:flex-wrap md:px-0">
                {entregadores.map((r) => {
                  const st = situacao(r);
                  return (
                    <li key={r.id} className="flex-none">
                      <button
                        type="button"
                        onClick={() => abrir(r)}
                        aria-label={`${r.nome}: ${SITUACAO_LABEL[st].label}`}
                        className="group flex w-[84px] flex-col items-center gap-1.5 border-0 bg-transparent p-0 text-center text-ink"
                      >
                        <span className="relative">
                          <span className={cx('flex rounded-full p-[3px] ring-2 transition-[box-shadow,transform] group-hover:scale-[1.04]', ANEL[st])}>
                            <Avatar initials={iniciais(r.nome)} foto={r.foto} tone={TOM[st]} size={56} />
                          </span>
                          {r.naRua.length > 0 && (
                            <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-info px-1 text-12 font-bold text-white tabular-nums ring-2 ring-bg">
                              {r.naRua.length}
                            </span>
                          )}
                        </span>
                        <span className="w-full truncate text-14 font-semibold">{r.nome}</span>
                        <span className={cx('w-full truncate text-12', st === 'deve' ? 'font-semibold text-warn-ink' : 'text-meta')}>{CURTO[st]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <div className="flex flex-wrap items-start gap-5">
        <Card as="section" radius={18} aria-labelledby="pr-t" className="flex w-full flex-[1_1_320px] flex-col gap-3 p-5">
          <h2 id="pr-t" className="m-0 flex items-center gap-2 text-16 font-semibold">
            <Dot tone="success" className="size-[9px]" />
            Prontos para sair
          </h2>
          {prontos.length === 0 && <p className="m-0 py-6 text-center text-14 text-meta">Nenhum pedido esperando entregador.</p>}
          {prontos.map((d) => {
            const escolhido = disponiveis.find((e) => e.id === pick[d.id]) ?? disponiveis[0];
            return (
              <div key={d.id} className="flex flex-col gap-3 border-t border-line-2 pt-3 first-of-type:border-t-0 first-of-type:pt-0">
                <div className="flex justify-between gap-2">
                  <strong className="font-bold">#{d.numero}</strong>
                  <strong className="font-bold tabular-nums">{brlCentavos(d.total)}</strong>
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
                <div role="radiogroup" aria-label={`Quem leva o pedido #${d.numero}`} className="flex flex-wrap gap-2">
                  {!disponiveis.length && <span>Nenhum entregador disponível neste turno.</span>}
                  {disponiveis.map((r) => {
                    const on = escolhido?.id === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setPick({ ...pick, [d.id]: r.id })}
                        className={cx('flex h-11 items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-14', on ? 'border-wine bg-wine-50 font-semibold text-wine' : 'border-line bg-surface text-ink hover:bg-hover')}
                      >
                        <Avatar initials={iniciais(r.nome)} foto={r.foto} tone={on ? 'wine' : 'neutral'} size={32} />
                        {r.nome}
                        {r.naRua.length > 0 && <span className="text-12 text-meta">{r.naRua.length} na rua</span>}
                      </button>
                    );
                  })}
                </div>
                {d.saiuAntes && <CobrarNovaTaxa sugestao={d.remuneracao} onChange={(v) => setNovaTaxa({ ...novaTaxa, [d.id]: v })} />}
                {escolhido && (
                  <Button variant="primary" className="h-12" onClick={() => void enviar(d, escolhido)}>
                    Enviar com {escolhido.nome}
                  </Button>
                )}
              </div>
            );
          })}
        </Card>

        <Card as="section" radius={18} aria-labelledby="rua-t" className="flex min-w-0 flex-[2_1_560px] flex-col gap-1 p-5">
          <h2 id="rua-t" className="m-0 mb-2 flex items-center gap-2 text-16 font-semibold">
            <Dot tone="info" className="size-[9px]" />
            Na rua agora
          </h2>
          {naRuaAgora.length === 0 && <p className="m-0 py-6 text-center text-14 text-meta">Nenhuma entrega na rua.</p>}
          {naRuaAgora.map(({ d, r }) => (
            <EntregaNaRua
              key={d.id}
              d={d}
              r={r}
              podeEndereco={podeEndereco}
              onAbrir={modoPdv ? undefined : () => abrir(r)}
              onConcluir={modoPdv ? undefined : () => setDialogo({ tipo: 'concluir', entrega: d })}
              onEndereco={() => setDialogo({ tipo: 'endereco', entrega: d })}
              onVoltou={modoPdv ? undefined : () => setDialogo({ tipo: 'voltou', entrega: d, entregador: r })}
              onTrocar={() => setDialogo({ tipo: 'trocar', entrega: d, entregador: r })}
            />
          ))}
        </Card>
      </div>

      {!modoPdv && (
        <Card as="section" radius={18} aria-labelledby="ac-t" className="flex flex-col gap-2 px-4 py-5 md:px-[22px]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="ac-t" className="m-0 text-16 font-semibold">
              Acerto com os entregadores
            </h2>
            <span className="text-13 text-support">Encerrar o período não quita o que ficou pendente.</span>
          </div>
          <ul className="m-0 list-none p-0 md:hidden">
            {entregadores.map((r) => {
              const st = situacao(r);
              const rem = r.periodo?.remuneracao;
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => abrir(r)} className="flex w-full items-center gap-3 border-0 border-t border-line-3 bg-transparent py-3 text-left text-ink">
                    <Avatar initials={iniciais(r.nome)} foto={r.foto} tone={TOM[st]} size={40} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-semibold">{r.nome}</span>
                      <span className="text-13 text-meta tabular-nums">
                        {r.periodo?.quantidadeEntregas ?? 0} entregas
                        {rem?.aPagar ? ` · a pagar ${brlCentavos(rem.aPagar)}` : ''}
                        {r.pendenteTotal ? ` · deve ${brlCentavos(r.pendenteTotal)}` : ''}
                      </span>
                    </span>
                    <span className={cx('rounded-full px-2 py-0.5 text-12 font-semibold whitespace-nowrap', SITUACAO_LABEL[st].cls)}>{CURTO[st]}</span>
                    <Icon name="chevronDireita" size={18} className="text-meta" />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="overflow-x-auto max-md:hidden">
            <table className="w-full min-w-[760px] border-collapse text-14">
              <thead>
                <tr>
                  {['Entregador', 'Entregas', 'Remuneração', 'A pagar', 'A devolver', 'Fundo de troco', 'Situação'].map((h, i) => (
                    <th key={h} scope="col" className={cx('border-b border-line-2 px-2 py-2.5 text-13 font-semibold text-meta', i > 0 && i < 6 ? 'text-right' : 'text-left')}>
                      {h}
                    </th>
                  ))}
                  <th scope="col" className="relative w-24 border-b border-line-2 px-2 py-2.5">
                    <span className="sr-only">Acertar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {entregadores.map((r) => {
                  const st = situacao(r);
                  const rem = r.periodo?.remuneracao;
                  return (
                    <tr key={r.id} className="transition-colors hover:bg-hover">
                      <td className="border-b border-line-3 px-2 py-2.5">
                        <span className="flex items-center gap-2.5 font-semibold">
                          <Avatar initials={iniciais(r.nome)} foto={r.foto} tone={TOM[st]} size={32} />
                          {r.nome}
                        </span>
                      </td>
                      <td className="border-b border-line-3 px-2 py-2.5 text-right tabular-nums">{r.periodo?.quantidadeEntregas ?? 0}</td>
                      <td className="border-b border-line-3 px-2 py-2.5 text-right tabular-nums">{rem ? brlCentavos(rem.devida) : '—'}</td>
                      <td className="border-b border-line-3 px-2 py-2.5 text-right font-bold tabular-nums">{rem?.aPagar ? brlCentavos(rem.aPagar) : '—'}</td>
                      <td className="border-b border-line-3 px-2 py-2.5 text-right tabular-nums">{r.pendenteTotal ? brlCentavos(r.pendenteTotal) : '—'}</td>
                      <td className="border-b border-line-3 px-2 py-2.5 text-right tabular-nums">{r.fundo ? brlCentavos(r.fundo) : '—'}</td>
                      <td className="border-b border-line-3 px-2 py-2.5">
                        <span className={cx('inline-flex rounded-full px-2.5 py-[3px] text-13 font-semibold whitespace-nowrap', SITUACAO_LABEL[st].cls)}>{SITUACAO_LABEL[st].label}</span>
                      </td>
                      <td className="border-b border-line-3 px-2 py-2.5 text-right">
                        <Button size="sm" onClick={() => abrir(r)}>
                          Acertar
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {detalhe && (
        <EntregadorDrawer
          r={detalhe}
          podeEndereco={podeEndereco}
          onClose={() => setDialogo(null)}
          onAcao={(d) => setDialogo(d)}
          onIniciar={() =>
            detalhe.pendenteTotal > 0
              ? setDialogo({ tipo: 'ciencia', entregador: detalhe })
              : void acao(() => services.entregas.iniciarPeriodo(detalhe.id, false), `Período de ${detalhe.nome} iniciado`, 'Não foi possível iniciar.')
          }
        />
      )}
      {dialogo?.tipo === 'voltou' && (
        <VoltouModal
          numero={dialogo.entrega.numero}
          entregador={dialogo.entregador.nome}
          sugestao={dialogo.entrega.remuneracao}
          onClose={() => setDialogo(null)}
          onConfirm={(d) => acao(() => services.entregas.voltou(dialogo.entrega.id, d), `Pedido #${dialogo.entrega.numero} voltou e está em Pronto.`, 'Não foi possível registrar a volta.')}
        />
      )}
      {dialogo?.tipo === 'trocar' && (
        <TrocarEntregadorModal
          numero={dialogo.entrega.numero}
          atual={{ id: dialogo.entregador.id, nome: dialogo.entregador.nome }}
          entregadores={disponiveis.map((e) => ({ id: e.id, nome: e.nome, foto: e.foto }))}
          onClose={() => setDialogo(null)}
          onConfirm={(d) =>
            acao(() => services.entregas.trocarEntregador(dialogo.entrega.id, d), `Pedido #${dialogo.entrega.numero} passou para ${entregadores.find((e) => e.id === d.entregadorId)?.nome ?? 'outro entregador'}.`, 'Não foi possível trocar o entregador.')
          }
        />
      )}
      {dialogo?.tipo === 'concluir' && (
        <ConcluirEntregaModal numero={dialogo.entrega.numero} falta={dialogo.entrega.falta} onClose={() => setDialogo(null)} onConfirm={(partes) => acao(() => services.entregas.concluir(dialogo.entrega.id, partes), `Pedido #${dialogo.entrega.numero} entregue.`, 'Não foi possível concluir.')} />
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
                    if (depois) {
                      await services.entregas.enviar(depois.pedidoId, e.id, undefined, modoPdv);
                      cupomDoDespacho(depois.numero);
                    }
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
          <SummaryRow key={i} label={a.diaria ? a.motivo : `Ajuste: ${a.motivo}`} value={<span className="font-normal">{brlCentavos(a.valor)}</span>} />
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
function EnderecoModal({ entrega, onClose, onConfirm }: { entrega: EntregaResumo; onClose: () => void; onConfirm: (e: { endereco: string; cidade?: string; taxa?: number; motivo?: string }) => Promise<unknown> }) {
  // CLI-004: o endereço novo em campos, com o CEP.
  const [campos, setCampos] = useState<CamposEndereco>(ENDERECO_VAZIO);
  const endereco = faltaNoEndereco(campos) ? '' : montarEndereco(campos);
  const [taxa, setTaxa] = useState('');
  const [motivo, setMotivo] = useState('');
  // Com o endereço completo, a taxa é refeita (depois de uma pausa na digitação); a prévia vale só para o endereço consultado.
  const cidade = campos.cidade.trim();
  const chave = `${endereco}|${cidade}`;
  const [resposta, setResposta] = useState<{ chave: string; r: PreviaTaxa } | null>(null);
  const rota = endereco && resposta?.chave === chave ? resposta.r : null;
  useEffect(() => {
    if (!endereco) return;
    const t = setTimeout(
      () => services.pedidos.taxaEntrega(endereco, cidade || undefined).then((r) => setResposta({ chave, r }), () => setResposta({ chave, r: { tipo: 'manual', motivo: 'Sem resposta do cálculo da rota' } })),
      500,
    );
    return () => clearTimeout(t);
  }, [endereco, cidade, chave]);
  const manual = rota && rota.tipo !== 'rota';
  const aviso = rota && rota.tipo !== 'rota' ? avisoDaTaxa(rota) : null;
  const faltaMotivo = !!aviso?.exigeMotivo && !motivo.trim();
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
          onClick={() => void onConfirm({ endereco, ...(campos.cidade.trim() && { cidade: campos.cidade.trim() }), ...(manual && { taxa: centavos(taxa), motivo: motivo.trim() }) })}
        >
          Mudar endereço
        </Button>
      }
    >
      <span className="text-14 text-body">Hoje: {entrega.endereco}</span>
      <EnderecoCampos valor={campos} onChange={setCampos} />
      <div className="flex flex-col gap-1.5 text-14">
        <SummaryRow label="Taxa cobrada hoje" value={<span className="font-normal">{brlCentavos(entrega.taxaEntrega)}</span>} />
        {rota?.tipo === 'rota' && <SummaryRow label={`Taxa pela rota (${rota.km.toFixed(1).replace('.', ',')} km)`} value={brlCentavos(Math.round(rota.taxa * 100))} />}
      </div>
      {manual && (
        <>
          <span role="note" className="text-13 font-medium text-warn-ink">
            {aviso?.texto}
          </span>
          <MoneyField label="Taxa de entrega" value={taxa} placeholder="0,00" onChange={(e) => setTaxa(e.target.value)} />
          <TextField label={aviso?.exigeMotivo ? 'Motivo' : 'Motivo (opcional)'} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </>
      )}
      <p className="m-0 rounded-12 bg-bg px-3.5 py-3 text-14 text-body">
        Se havia desconto na entrega, ele continua. Se o cliente já pagou, a diferença fica a cobrar ou a devolver no Receber pagamento. A remuneração do entregador segue a taxa nova.
      </p>
    </Modal>
  );
}

/** Anel e tom do avatar pela situação do entregador: o que pede atenção aparece primeiro na cor. */
const ANEL: Record<Situacao, string> = {
  na_rua: 'ring-info',
  deve: 'ring-warn',
  a_pagar: 'ring-gold',
  em_dia: 'ring-ok',
  sem_periodo: 'ring-line',
};
const TOM: Record<Situacao, AvatarTone> = { na_rua: 'blue', deve: 'gold', a_pagar: 'gold', em_dia: 'green', sem_periodo: 'neutral' };
const CURTO: Record<Situacao, string> = { na_rua: 'Na rua', deve: 'Deve valor', a_pagar: 'A receber', em_dia: 'No restaurante', sem_periodo: 'Sem período' };

/** Uma entrega na rua. Na janela lateral (estreita), os botões descem para a linha de baixo. */
function EntregaNaRua({
  d,
  r,
  estreito,
  podeEndereco,
  onAbrir,
  onConcluir,
  onEndereco,
  onVoltou,
  onTrocar,
}: {
  d: EntregaResumo;
  r?: Entregador;
  estreito?: boolean;
  podeEndereco: boolean;
  onAbrir?: () => void;
  /** Sem ele (PDV da loja, INT-005 c), o "Entregue" fica com o caixa. */
  onConcluir?: () => void;
  onEndereco: () => void;
  onVoltou?: () => void;
  onTrocar: () => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 border-t border-line-2 py-3 first-of-type:border-t-0">
      {/* UX-01: a informação fica numa linha só dela; os botões vêm embaixo e não espremem o cliente e o endereço. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex min-w-[180px] flex-1 flex-col text-14">
          <span className="flex min-w-0 items-baseline gap-2">
            <strong className="flex-none font-bold">#{d.numero}</strong>
            <span className="truncate font-semibold">{d.cliente}</span>
          </span>
          <span className="truncate text-support">
            {d.hora && <span className="text-meta">{d.hora} · </span>}
            {d.endereco}
          </span>
        </span>
        {r && onAbrir && (
          <button type="button" onClick={onAbrir} className="flex flex-none items-center gap-2 border-0 bg-transparent p-0 text-14 text-body hover:text-wine">
            <Avatar initials={iniciais(r.nome)} foto={r.foto} tone="blue" size={28} />
            {r.nome}
          </button>
        )}
        {r && !onAbrir && (
          <span className="flex flex-none items-center gap-2 text-14 text-body">
            <Avatar initials={iniciais(r.nome)} foto={r.foto} tone="blue" size={28} />
            {r.nome}
          </span>
        )}
        <span className={cx('flex-none text-14', !estreito && 'lg:w-[96px] lg:text-right')}>
          <span className={cx('text-12 text-meta', !estreito && 'lg:block')}>{d.falta > 0 ? 'Receber ' : 'Pagamento '}</span>
          <strong className="font-bold whitespace-nowrap tabular-nums">{d.falta > 0 ? brlCentavos(d.falta) : 'Quitado'}</strong>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {/* ENT-003: quem cria pedidos registra a volta e a troca de entregador. */}
        {podeEndereco && (
          <>
            <Button size="sm" variant="quiet" onClick={onEndereco}>
              Mudar endereço
            </Button>
            {onVoltou && (
              <Button size="sm" variant="quiet" onClick={onVoltou}>
                Voltou
              </Button>
            )}
            <Button size="sm" variant="quiet" onClick={onTrocar}>
              Trocar entregador
            </Button>
          </>
        )}
        {/* UX-46: "Entregue" é a ação mais usada: em destaque, à direita. */}
        {onConcluir && (
          <Button size="sm" variant="primary" className="ml-auto px-5" onClick={onConcluir}>
            Entregue
          </Button>
        )}
      </div>
    </div>
  );
}

/** Tudo de um entregador: entregas do período, o que ele deve, fundo de troco e o acerto. */
function EntregadorDrawer({ r, podeEndereco, onClose, onAcao, onIniciar }: { r: Entregador; podeEndereco: boolean; onClose: () => void; onAcao: (d: Dialogo) => void; onIniciar: () => void }) {
  const st = situacao(r);
  const p = r.periodo;
  const rem = p?.remuneracao;
  const entregues = p?.entregas.filter((x) => x.etapa === 'concluido') ?? [];
  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      width={520}
      title={
        <span className="flex items-center gap-3">
          <Avatar initials={iniciais(r.nome)} foto={r.foto} tone={TOM[st]} size={44} />
          {r.nome}
        </span>
      }
      subtitle={!p ? 'Sem período aberto' : `Período desde ${p.desde}`}
      footer={
        p ? (
          <>
            <Button variant="quiet" disabled={r.naRua.length > 0} onClick={() => onAcao({ tipo: 'encerrar', entregador: r })}>
              Encerrar período
            </Button>
            <Button variant="primary" className="px-5" disabled={!rem?.aPagar} onClick={() => onAcao({ tipo: 'remuneracao', entregador: r })}>
              Pagar remuneração
            </Button>
          </>
        ) : (
          <Button variant="primary" className="px-5" onClick={onIniciar}>
            Iniciar período
          </Button>
        )
      }
    >
      <span className={cx('self-start rounded-full px-2.5 py-[3px] text-13 font-semibold', SITUACAO_LABEL[st].cls)}>{SITUACAO_LABEL[st].label}</span>

      {r.pendenteTotal > 0 && (
        <div className="flex flex-col gap-2.5 rounded-14 border border-warn-line bg-warn-surface p-3.5">
          <span className="text-14 text-body">
            Deve <strong className="text-ink">{brlCentavos(r.pendenteTotal)}</strong> de {r.pendencias.map((x) => `#${x.pedido}`).join(', ')}
            {r.pendenteAnterior > 0 ? `, ${brlCentavos(r.pendenteAnterior)} de períodos anteriores` : ''}.
          </span>
          <Button variant="primary" onClick={() => onAcao({ tipo: 'repasse', entregador: r })}>
            Receber de {r.nome}
          </Button>
        </div>
      )}

      <section className="flex flex-col">
        <h3 className="m-0 mb-1 text-15 font-semibold">Na rua</h3>
        {r.naRua.length === 0 && <p className="m-0 py-2 text-14 text-meta">Nenhuma entrega na rua.</p>}
        {r.naRua.map((d) => (
          <EntregaNaRua
            key={d.id}
            d={d}
            estreito
            podeEndereco={podeEndereco}
            onConcluir={() => onAcao({ tipo: 'concluir', entrega: d })}
            onEndereco={() => onAcao({ tipo: 'endereco', entrega: d })}
            onVoltou={() => onAcao({ tipo: 'voltou', entrega: d, entregador: r })}
            onTrocar={() => onAcao({ tipo: 'trocar', entrega: d, entregador: r })}
          />
        ))}
      </section>

      {p && (
        <section className="flex flex-col gap-1.5 border-t border-line-2 pt-4 text-14">
          <h3 className="m-0 mb-1 text-15 font-semibold">Acerto do período</h3>
          <SummaryRow label={`${p.quantidadeEntregas} ${p.quantidadeEntregas === 1 ? 'entrega concluída' : 'entregas concluídas'}`} value={<span className="font-normal tabular-nums">{brlCentavos(rem?.entregas ?? 0)}</span>} />
          {rem?.ajustes.map((a, i) => (
            <SummaryRow key={i} label={a.diaria ? a.motivo : `Ajuste: ${a.motivo}`} value={<span className="font-normal tabular-nums">{brlCentavos(a.valor)}</span>} />
          ))}
          {!!rem?.paga && <SummaryRow label="Já pago" value={<span className="font-normal tabular-nums">− {brlCentavos(rem.paga)}</span>} />}
          <SummaryRow strong label="Remuneração a pagar" value={<span className="tabular-nums">{brlCentavos(rem?.aPagar ?? 0)}</span>} />
          {entregues.length > 0 && (
            <span className="text-13 text-meta">
              Entregues: {entregues.map((x) => `#${x.numero}`).join(', ')}
            </span>
          )}
        </section>
      )}

      <section className="flex flex-col gap-2 border-t border-line-2 pt-4">
        <div className="flex items-center justify-between gap-2 text-14">
          <span className="font-semibold">Fundo de troco com ele</span>
          <strong className="tabular-nums">{brlCentavos(r.fundo)}</strong>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onAcao({ tipo: 'fundo', entregador: r })}>
            Fundo de troco
          </Button>
          {p && (
            <Button size="sm" onClick={() => onAcao({ tipo: 'ajuste', entregador: r })}>
              Ajuste na remuneração
            </Button>
          )}
          <Button size="sm" variant="quiet" onClick={() => onAcao({ tipo: 'comprovantes', entregador: r })}>
            Comprovantes
          </Button>
        </div>
      </section>
    </Modal>
  );
}
