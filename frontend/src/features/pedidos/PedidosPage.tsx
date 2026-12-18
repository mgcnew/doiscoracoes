import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Avatar, Button, ButtonLink, Checkbox, Dot, FiltroResponsivo, Icon, Modal, SearchField, Segmented, SelectField, TextField, Tooltip, useToast, type Tone } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useOrders } from '@/hooks/useOrders';
import { diaEHora, useAgora } from '@/hooks/useAgora';
import { useUser } from '@/app/session';
import { tem } from '@/domain/user';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { LIVE_STAGES, TYPE_TAG, isLate, isLive, matchesSearch, matchesType, nextStep, type Order, type OrderStage, type TypeFilter } from '@/domain/pedidos';
import { brl, brlCentavos } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useCarregando } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import { AlterarPedido } from './AlterarPedido';
import { extrasDoPedido, reimprimir } from './acoesDoPedido';
import { imprimirContaAqui, useImprimirConta } from './contaNoPdv';
import { usePreferenciasDoAparelho } from '@/lib/aparelho';
import { TabelaPedidos, type Ordem } from './TabelaPedidos';
import { ConcluirEntregaModal } from '../entregas/ConcluirEntrega';
import { CobrarNovaTaxa, TrocarEntregadorModal, VoltouModal } from '../entregas/NaoDeuCerto';
import { iniciaisDe } from '@/domain/equipe';

const FILTERS: Array<{ value: TypeFilter; label: string }> = [
  { value: 'todos', label: 'Todos' },
  { value: 'mesa', label: 'Mesa' },
  { value: 'balcao', label: 'Balcão' },
  { value: 'delivery', label: 'Delivery' },
];

const novaChave = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `e-${Date.now()}-${Math.random().toString(36).slice(2)}`);

type Visao = 'quadro' | 'tabela';
const CHAVE_VISAO = 'pedidos.visao';

/** A visão escolhida fica no aparelho (o caixa pode usar a tabela e a cozinha, o quadro). */
function visaoGuardada(): Visao {
  try {
    return window.localStorage.getItem(CHAVE_VISAO) === 'tabela' ? 'tabela' : 'quadro';
  } catch {
    return 'quadro';
  }
}

/** Quadro do salão e da cozinha: uma coluna por etapa (desktop, tablet e celular). */
/** Até a primeira carga chegar, o esqueleto da tela (e não "nada cadastrado"). */
export function PedidosPage() {
  const carregando = useCarregando(services.pedidos);
  return carregando ? <EsqueletoPagina formato="quadro" titulo="Pedidos" /> : <PedidosPageConteudo />;
}

function PedidosPageConteudo() {
  const orders = useOrders();
  const navigate = useNavigate();
  const toast = useToast();
  const agora = useAgora();
  const user = useUser();
  const [cancelando, setCancelando] = useState<Order | null>(null);
  // PED-002: o painel lê o pedido da lista ao vivo, para mostrar cada mudança assim que salva.
  const [alterandoId, setAlterandoId] = useState<number | null>(null);
  const alterando = orders.find((o) => o.id === alterandoId && isLive(o)) ?? null;
  const podeAlterar = tem(user, 'ped_criar');
  const [motivoCancelar, setMotivoCancelar] = useState('');
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<TypeFilter>('todos');
  const [visao, setVisao] = useState<Visao>(visaoGuardada);
  const trocarVisao = (v: Visao) => {
    setVisao(v);
    try {
      window.localStorage.setItem(CHAVE_VISAO, v);
    } catch {
      // Sem armazenamento (janela anônima): vale só até sair da tela.
    }
  };
  // Tela média (tablet, notebook pequeno): o quadro não cabe em quatro colunas, então é sempre a
  // tabela. No celular e no computador, a pessoa escolhe (decisão de 10/12/2026).
  const media = useTelaMedia();
  const vendo: Visao = media ? 'tabela' : visao;
  // Na tabela, as etapas viram filtro (no quadro, cada uma tem a sua coluna).
  const [etapa, setEtapa] = useState<'todas' | OrderStage>('todas');
  const [ordem, setOrdem] = useState<Ordem>({ campo: 'etapa', crescente: true });
  const [q, setQ] = useState(params.get('pedido') ?? '');
  const [refusing, setRefusing] = useState<Order | null>(null);
  const loadMotivos = useCallback(() => services.pedidos.motivosRecusa(), []);
  const motivos = useResource(loadMotivos).data ?? [];
  const [reason, setReason] = useState('');
  const motivo = reason || motivos[0] || '';

  const live = useMemo(() => orders.filter(isLive), [orders]);
  const visible = live.filter((o) => matchesType(o, filter) && matchesSearch(o, q));
  const naTabela = visible.filter((o) => etapa === 'todas' || o.stage === etapa);
  // FIN-001: cancelar exige permissão e motivo; na demonstração fica escondido.
  const cancelarDe = (o: Order) => (!services.auth.demo && tem(user, 'ped_cancel') && o.stage !== 'aguardando' ? () => setCancelando(o) : undefined);
  const alterarDe = (o: Order) => (podeAlterar && o.tipo !== 'mesa' ? () => setAlterandoId(o.id) : undefined);
  // ENT-003: quem cria e edita pedidos registra a volta e a troca de entregador (na demonstração, sem servidor, também).
  const voltouDe = (o: Order) => (podeAlterar ? () => setVoltando(o) : undefined);
  const trocarDe = (o: Order) => (podeAlterar ? () => { listaEntregadores.reload(); setTrocando(o); } : undefined);

  const [viaDespacho, setViaDespacho] = useState(true);
  const [despachando, setDespachando] = useState<Order | null>(null);
  // INT-005 (c): no PDV da loja, a conta e o cupom do despacho saem no próprio aparelho.
  const { modoPdv } = usePreferenciasDoAparelho();
  const imprimirConta = useImprimirConta();
  const cupomDoDespacho = (o: Order) => imprimirContaAqui(o.id).catch(() => toast.show({ message: `O cupom do pedido #${o.id} não saiu: peça ao caixa para imprimir.` }));
  // FIN-048: o delivery que voltou, para dizer como o cliente pagou.
  const [entregando, setEntregando] = useState<Order | null>(null);
  // ENT-003: voltou sem entregar, troca de entregador na rua e a nova taxa na nova saída.
  // Quadro: no computador, vai até o fim da tela e cada coluna rola por dentro.
  const quadro = useRef<HTMLDivElement>(null);
  const [alturaDoQuadro, setAlturaDoQuadro] = useState<{ height: number; marginBottom: number } | null>(null);
  useEffect(() => {
    const el = quadro.current;
    if (!el) return setAlturaDoQuadro(null);
    const largo = window.matchMedia('(min-width: 1024px)');
    const medir = () => {
      if (!largo.matches) return setAlturaDoQuadro(null);
      const topo = el.getBoundingClientRect().top + (document.scrollingElement?.scrollTop ?? 0);
      // A margem de baixo da página vira 16 px, para o quadro acabar junto com a tela.
      const margem = parseFloat(getComputedStyle(el.parentElement ?? el).paddingBottom) || 0;
      const height = Math.max(360, Math.floor(window.innerHeight - topo - 16));
      setAlturaDoQuadro((a) => (a?.height === height ? a : { height, marginBottom: 16 - margem }));
    };
    medir();
    window.addEventListener('resize', medir);
    largo.addEventListener('change', medir);
    const obs = new ResizeObserver(medir);
    if (el.parentElement?.firstElementChild) obs.observe(el.parentElement.firstElementChild);
    return () => {
      window.removeEventListener('resize', medir);
      largo.removeEventListener('change', medir);
      obs.disconnect();
    };
  }, [vendo]);

  const [voltando, setVoltando] = useState<Order | null>(null);
  const [trocando, setTrocando] = useState<Order | null>(null);
  const [novaTaxa, setNovaTaxa] = useState(0);
  const loadEntregadores = useCallback(() => services.pedidos.entregadores(), []);
  const listaEntregadores = useResource(loadEntregadores);
  const entregadores = [...(listaEntregadores.data ?? [])].sort((a,b) => a.naRua - b.naRua || a.saidas - b.saidas);
  const falhou = (e: unknown) => toast.show({ message: e instanceof Error ? e.message : 'Não foi possível concluir. Tente de novo.' });

  const advance = async (o: Order) => {
    if (o.tipo === 'delivery' && o.stage === 'pronto') {
      listaEntregadores.reload();
      setNovaTaxa(0);
      setViaDespacho(true);
      return setDespachando(o);
    }
    const step = nextStep(o, undefined, modoPdv);
    if (!step) return;
    if (step.imprimirConta) return void imprimirConta(o);
    if (step.irPara) return navigate(step.irPara);
    if (step.perguntar === 'entregue') return setEntregando(o);
    const before = { stage: o.stage, tempo: o.tempo, quem: o.quem, entregador: o.entregador };
    try {
      await services.pedidos.update(o.id, step.patch);
      if (modoPdv && step.patch.stage === 'entrega') void cupomDoDespacho(o);
      toast.show({ message: step.message, undo: () => void services.pedidos.update(o.id, before).catch(falhou) });
    } catch (e) {
      falhou(e);
    }
  };

  const despachar = async (o: Order, entregador: { id: string; nome: string }) => {
    setDespachando(null);
    try {
      const taxa = o.saiuAntes ? novaTaxa : 0;
      const dados = nextStep(o, entregador.nome)?.patch;
      await services.pedidos.update(o.id, { ...dados, stage: 'entrega', entregadorId: entregador.id, entregador: entregador.nome }, { novaTaxa: taxa, cupomAqui: modoPdv || !viaDespacho });
      if (modoPdv && viaDespacho) void cupomDoDespacho(o);
      // Com nova taxa cobrada, voltar atrás não tira a taxa: corrige-se pelo "Voltou sem entregar".
      toast.show({ message: `Pedido #${o.id} saiu para entrega com ${entregador.nome}${taxa ? `, com nova taxa de ${brlCentavos(taxa)}` : ''}.`, ...(!taxa && { undo: () => void services.pedidos.update(o.id, { stage: 'pronto' }).catch(falhou) }) });
    } catch (e) {
      falhou(e);
    }
  };

  const confirmRefuse = async () => {
    if (!refusing) return;
    const o = refusing;
    try {
      await services.pedidos.refuse(o.id, motivo);
      setRefusing(null);
      toast.show({ message: `Pedido #${o.id} recusado e guardado no histórico.` });
    } catch (e) {
      falhou(e);
    }
  };

  return (
    <Page className="xl:px-8 xl:pt-7 xl:pb-10" >
      <PageHeader
        title="Pedidos"
        description={`${services.auth.demo ? 'Sábado, 28/11, 20h40' : diaEHora(agora)}. Toque na ação do cartão para passar o pedido para a próxima etapa.`}
        actions={
          <>
            <SearchField
              label="Buscar pedido"
              placeholder="Número, cliente ou mesa"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              wrapperClassName="w-full sm:w-[260px]"
            />
            <ButtonLink to="/cozinha" variant="quiet" title="Abre a tela da cozinha em tela cheia">
              Cozinha
            </ButtonLink>
            <ButtonLink to="/pedidos/historico" variant="quiet">
              Histórico
            </ButtonLink>
            <ButtonLink to="/pedidos/novo" variant="primary" icon="novo">
              Novo pedido
            </ButtonLink>
          </>
        }
      />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <FiltroResponsivo label="Tipo de pedido" value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ ...f, count: live.filter((o) => matchesType(o, f.value)).length }))}>
          <div role="group" aria-label="Filtrar por tipo" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => {
              const on = f.value === filter;
              const count = live.filter((o) => matchesType(o, f.value)).length;
              return (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(f.value)}
                  className={cx(
                    'flex h-10 items-center gap-2 rounded-full border px-3.5 text-14',
                    on ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface font-medium text-ink',
                  )}
                >
                  {f.label}
                  <span className={cx('rounded-full px-[7px] py-px text-12 font-bold', on ? 'bg-white/20' : 'bg-chip text-body')}>{count}</span>
                </button>
              );
            })}
          </div>
          </FiltroResponsivo>
          {vendo === 'tabela' && (
            <FiltroResponsivo
              label="Etapa"
              value={etapa}
              onChange={setEtapa}
              options={[{ value: 'todas' as const, label: 'Todas as etapas', count: visible.length }, ...LIVE_STAGES.map((s) => ({ value: s.id, label: s.title, count: visible.filter((o) => o.stage === s.id).length }))]}
            >
              <div role="group" aria-label="Filtrar por etapa" className="flex flex-wrap gap-2">
                {[{ id: 'todas' as const, title: 'Todas as etapas', tone: null }, ...LIVE_STAGES].map((s) => {
                  const on = s.id === etapa;
                  const count = s.id === 'todas' ? visible.length : visible.filter((o) => o.stage === s.id).length;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setEtapa(s.id)}
                      className={cx('flex h-9 items-center gap-2 rounded-full border px-3 text-13', on ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface font-medium text-ink')}
                    >
                      {s.tone && <Dot tone={s.tone} className="size-[8px]" />}
                      {s.title}
                      <span className={cx('rounded-full px-[7px] py-px text-12 font-bold', on ? 'bg-white/20' : 'bg-chip text-body')}>{count}</span>
                    </button>
                  );
                })}
              </div>
            </FiltroResponsivo>
          )}
        </div>
        {!media && (
          <Segmented
            label="Forma de ver os pedidos"
            value={visao}
            onChange={trocarVisao}
            options={[
              { value: 'quadro', label: 'Quadro' },
              { value: 'tabela', label: 'Tabela' },
            ]}
          />
        )}
      </div>

      {/* Quadro: no computador, as quatro etapas numa linha, cada coluna rolando por dentro. No celular, uma faixa por etapa, com os pedidos deslizando para o lado. */}
      {vendo === 'tabela' ? (
        <TabelaPedidos
          pedidos={naTabela}
          ordem={ordem}
          onOrdem={setOrdem}
          vazio={q || filter !== 'todos' || etapa !== 'todas' ? 'Nenhum pedido com esse filtro.' : 'Nenhum pedido em andamento.'}
          acoes={{ onAdvance: (o) => void advance(o), onRefuse: setRefusing, onCancel: cancelarDe, onAlterar: alterarDe, onVoltou: voltouDe, onTrocar: trocarDe }}
        />
      ) : (
        <div
          ref={quadro}
          style={alturaDoQuadro ?? undefined}
          className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-5 lg:-mx-1 lg:grid-cols-none lg:grid-flow-col lg:auto-cols-[minmax(200px,1fr)] lg:items-stretch lg:gap-3.5 lg:overflow-x-auto lg:px-1 lg:pb-1"
        >
          {LIVE_STAGES.map((s) => {
            const cards = visible.filter((o) => o.stage === s.id);
            return (
              <ColunaDoQuadro key={s.id} titulo={s.title} tone={s.tone} total={cards.length}>
                {cards.length === 0 && (
                  <p className="m-0 rounded-14 border border-dashed border-line px-2.5 py-5 text-center text-14 text-meta">
                    {q || filter !== 'todos' ? 'Nenhum pedido com esse filtro.' : s.empty}
                  </p>
                )}
                {cards.map((o) => (
                  <OrderCard
                    key={o.id}
                    order={o}
                    onAdvance={() => void advance(o)}
                    onRefuse={() => setRefusing(o)}
                    onCancel={cancelarDe(o)}
                    onAlterar={alterarDe(o)}
                    onVoltou={voltouDe(o)}
                    onTrocar={trocarDe(o)}
                  />
                ))}
              </ColunaDoQuadro>
            );
          })}
        </div>
      )}

      {voltando && (
        <VoltouModal
          numero={voltando.id}
          entregador={voltando.entregador}
          sugestao={voltando.taxaCalculada ?? 0}
          onClose={() => setVoltando(null)}
          onConfirm={async (d) => {
            const o = voltando;
            try {
              await services.pedidos.voltou(o.id, d);
              setVoltando(null);
              toast.show({ message: `Pedido #${o.id} voltou e está em Pronto.${d.pagarAoEntregador ? ` ${brlCentavos(d.pagarAoEntregador)} para o entregador no acerto.` : ''}` });
            } catch (e) {
              falhou(e);
            }
          }}
        />
      )}
      {trocando && (
        <TrocarEntregadorModal
          numero={trocando.id}
          atual={trocando.entregadorId && trocando.entregador ? { id: trocando.entregadorId, nome: trocando.entregador } : undefined}
          entregadores={entregadores}
          onClose={() => setTrocando(null)}
          onConfirm={async (d) => {
            const o = trocando;
            try {
              await services.pedidos.trocarEntregador(o.id, d);
              setTrocando(null);
              toast.show({ message: `Pedido #${o.id} passou para ${entregadores.find((e) => e.id === d.entregadorId)?.nome ?? 'outro entregador'}.` });
            } catch (e) {
              falhou(e);
            }
          }}
        />
      )}
      {entregando && (
        <ConcluirEntregaModal
          numero={entregando.id}
          // Na demonstração os pedidos não trazem o que falta: o que não está pago, inteiro.
          falta={entregando.falta ?? (entregando.pag.startsWith('Pago') ? 0 : Math.round(entregando.total * 100))}
          onClose={() => setEntregando(null)}
          onConfirm={async (meio) => {
            const o = entregando;
            try {
              await services.pedidos.entregue(o.id, meio ? { chave: novaChave(), meio } : null);
              setEntregando(null);
              toast.show({ message: `Pedido #${o.id} entregue e concluído.` });
            } catch (e) {
              falhou(e);
            }
          }}
        />
      )}

      <Modal
        open={!!refusing}
        onClose={() => setRefusing(null)}
        title={`Recusar o pedido #${refusing?.id ?? ''}?`}
        width={440}
        variant="dialog"
        hideClose
        footer={
          <>
            <Button onClick={() => setRefusing(null)}>Voltar</Button>
            <Button variant="primary" className="bg-bad-ink hover:bg-bad-ink/90" disabled={!motivo} onClick={() => void confirmRefuse()}>
              Recusar pedido
            </Button>
          </>
        }
      >
        <p className="m-0 text-15 text-body">
          O pedido de {refusing?.cliente ?? 'cliente'} sai do quadro e fica no histórico como recusado.
          {refusing?.tel ? ` Avise a cliente pelo telefone ${refusing.tel}.` : ''}
        </p>
        <SelectField label="Motivo" value={motivo} onChange={(e) => setReason(e.target.value)} options={motivos.map((r) => ({ value: r, label: r }))} />
      </Modal>

      <Modal
        open={!!cancelando}
        onClose={() => setCancelando(null)}
        title={`Cancelar o pedido #${cancelando?.id ?? ''}?`}
        width={440}
        variant="dialog"
        footer={
          <>
            <Button onClick={() => setCancelando(null)}>Voltar</Button>
            <Button
              variant="danger"
              disabled={!motivoCancelar.trim()}
              onClick={async () => {
                const o = cancelando;
                if (!o) return;
                try {
                  await services.pedidos.cancelar(o.id, motivoCancelar.trim());
                  setCancelando(null);
                  setMotivoCancelar('');
                  // FIN-001, FIN-016: pedido com pagamento vai para a devolução ao cliente.
                  const pago = o.pag.startsWith('Pago') || o.pag.includes('já pagos');
                  if (pago && modoPdv) {
                    toast.show({ message: `Pedido #${o.id} cancelado. Ele tinha pagamento: a devolução é registrada no caixa.` });
                  } else if (pago) {
                    toast.show({ message: `Pedido #${o.id} cancelado. Ele tinha pagamento: registre a devolução.` });
                    navigate(`/pedidos/${o.id}/pagamento`);
                  } else {
                    toast.show({ message: `Pedido #${o.id} cancelado e guardado no histórico.` });
                  }
                } catch (e) {
                  falhou(e);
                }
              }}
            >
              Cancelar pedido
            </Button>
          </>
        }
      >
        <p className="m-0 text-15 text-body">O pedido sai do quadro e da cozinha. O número e o motivo ficam no histórico.</p>
        <TextField label="Motivo" value={motivoCancelar} placeholder="Ex.: cliente desistiu" onChange={(e) => setMotivoCancelar(e.target.value)} />
      </Modal>

      {alterando && <AlterarPedido key={alterando.id} order={alterando} podeCancelar={tem(user, 'ped_cancel')} onClose={() => setAlterandoId(null)} />}

      <Modal open={!!despachando} onClose={() => setDespachando(null)} title={`Quem leva o pedido #${despachando?.id ?? ''}?`} width={420} variant="dialog">
        {listaEntregadores.status === 'loading' ? <p>Consultando entregadores…</p> : listaEntregadores.status === 'error' ?
          <Button onClick={listaEntregadores.reload}>Tentar carregar entregadores novamente</Button> : entregadores.length === 0 ? (
          <p className="m-0 text-15 text-body">Nenhum entregador disponível neste turno. Confira os horários em Usuários e permissões.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {despachando?.saiuAntes && <CobrarNovaTaxa key={despachando.id} sugestao={despachando.taxaCalculada ?? 0} onChange={setNovaTaxa} />}
            <Checkbox checked={viaDespacho} onChange={setViaDespacho}>Imprimir cupom não fiscal ao despachar</Checkbox>
            <span className="mb-2 text-13 text-support">{viaDespacho ? 'Desmarque se já imprimiu a via do cliente.' : 'O pedido sairá sem outra via do cupom.'}</span>
            {entregadores.map((e, i) => (
              <Button key={e.id} className="min-h-16 justify-start gap-3" onClick={() => despachando && void despachar(despachando, e)}>
                <Avatar initials={iniciaisDe(e.nome)} tone="neutral" foto={e.foto} size={36} />
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate">{e.nome}</span>
                  <span className="block text-13 font-normal">{e.naRua} na rua · {e.saidas} no turno</span>
                </span>
                {i === 0 && entregadores.length > 1 && <span className="text-13">Sugerido</span>}
              </Button>
            ))}
          </div>
        )}
      </Modal>
    </Page>
  );
}

function OrderCard({
  order: o,
  onAdvance,
  onRefuse,
  onCancel,
  onAlterar,
  onVoltou,
  onTrocar,
}: {
  order: Order;
  onAdvance: () => void;
  onRefuse: () => void;
  onCancel?: () => void;
  onAlterar?: () => void;
  onVoltou?: () => void;
  onTrocar?: () => void;
}) {
  const { modoPdv } = usePreferenciasDoAparelho();
  const imprimirConta = useImprimirConta();
  const step = nextStep(o, undefined, modoPdv);
  const atrasado = o.stage === 'preparo' && isLate(o);
  const toast = useToast();
  const cupomCliente = o.tipo === 'delivery' && (o.stage === 'pronto' || o.stage === 'entrega');
  const rotuloImpressao = cupomCliente ? 'Imprimir cupom não fiscal' : 'Imprimir comanda';
  const [imprimindo, setImprimindo] = useState(false);
  const imprimir = async () => {
    if (imprimindo) return;
    setImprimindo(true);
    try {
      if (cupomCliente) await imprimirContaAqui(o.id, true);
      else await reimprimir(o, true);
    } catch {
      toast.show({ message: 'Impressão sem confirmação. Confira a fila antes de tentar novamente.' });
    } finally {
      setImprimindo(false);
    }
  };
  const [aberto, setAberto] = useState(false);
  const extras = extrasDoPedido(o, step, { onAlterar, onCancel, onVoltou, onTrocar, onImprimirConta: () => void imprimirConta(o) }, modoPdv).filter((x) => cupomCliente || x.chave !== 'imprimir');
  const listaId = `mais-${o.id}`;

  return (
    <article
      className={cx(
        'flex flex-col gap-2.5 rounded-14 bg-surface p-3.5 shadow-[0_1px_2px_rgb(34_27_27/.05)]',
        // O que espera confirmação se destaca no próprio cartão, não pintando a coluna.
        o.stage === 'aguardando' ? 'border-[1.5px] border-warn-line' : 'border border-line',
      )}
    >
      {/* Número e horário numa linha; as etiquetas embaixo, livres para quebrar sem cobrir o horário. */}
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <strong className="text-16 font-bold">#{o.id}</strong>
          <span className={cx('text-13 whitespace-nowrap', o.stage === 'aguardando' ? 'font-semibold text-warn-ink' : atrasado ? 'font-semibold text-bad-ink' : 'text-meta')}>
            {atrasado ? `${o.tempo} · atrasado` : o.tempo}
          </span>
        </div>
        <span className="flex flex-wrap items-center gap-1.5">
          <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold', TYPE_TAG[o.tipo])}>{o.onde}</span>
          {o.alterado && <span className="rounded-full bg-warn-bg px-2 py-0.5 text-12 font-bold text-warn-ink">Alterado</span>}
        </span>
        <span className="text-13 text-support">{o.quem}</span>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-14">
        {o.itens.map((i, idx) => (
          <li key={idx} className="flex flex-col">
            <span>
              <strong className="font-semibold">{i.q}x</strong> {i.nome}
            </span>
            {i.obs && <span className="self-start rounded-6 bg-warn-surface px-1.5 py-px text-13 text-warn-ink">{i.obs}</span>}
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between gap-2 border-t border-line-3 pt-2">
        <span className="text-13 text-support">{o.pag}</span>
        <strong className="font-bold whitespace-nowrap">{brl(o.total)}</strong>
      </div>
      {step && (
        // Texto do botão numa linha só: se não couberem lado a lado, a ação principal ganha a linha de cima inteira.
        <div className="flex flex-wrap-reverse gap-2">
          {o.stage === 'aguardando' && (
            <Tooltip lado="acima" texto="Recusa o pedido; o motivo é pedido em seguida" className="flex grow">
              <Button variant="danger" className="w-full px-3" onClick={onRefuse}>
                Recusar
              </Button>
            </Tooltip>
          )}
          <Tooltip lado="acima" texto={step.dica} className="flex max-w-full min-w-0 grow-[3]">
            <Button variant={VARIANTE_NO_QUADRO[o.stage] ?? 'secondary'} className="w-full min-w-0 px-3" onClick={onAdvance}>
              <span className="truncate">{step.label}</span>
            </Button>
          </Tooltip>
        </div>
      )}
      <div className="-mb-1 flex items-center justify-between gap-2">
        {extras.length > 0 && (
          <button
            type="button"
            aria-expanded={aberto}
            aria-controls={listaId}
            aria-label={`${aberto ? 'Menos' : 'Mais'} opções do pedido #${o.id}`}
            onClick={() => setAberto((v) => !v)}
            className="flex h-11 items-center gap-1 rounded-8 border-0 bg-transparent px-1 text-13 font-semibold text-support hover:text-ink"
          >
            {aberto ? 'Menos opções' : 'Mais opções'}
            <Icon name="chevronBaixo" size={16} className={cx('transition-transform', aberto && 'rotate-180')} />
          </button>
        )}
        <Tooltip lado="acima" texto={rotuloImpressao} className="ml-auto">
          <button
            type="button"
            aria-label={`${rotuloImpressao} do pedido #${o.id}`}
            disabled={imprimindo}
            aria-busy={imprimindo}
            onClick={() => void imprimir()}
            className="inline-flex size-11 items-center justify-center rounded-10 border-0 bg-transparent text-support hover:bg-hover hover:text-wine focus-visible:text-wine disabled:opacity-50"
          >
            <Icon name="imprimir" size={20} />
          </button>
        </Tooltip>
      </div>
      {aberto && extras.length > 0 && (
        <ul id={listaId} className="m-0 flex list-none flex-col border-t border-line-3 p-0 pt-1">
          {extras.map((x) => {
            const classes = cx('flex h-11 w-full items-center gap-2.5 rounded-10 border-0 bg-transparent px-2 text-left text-14 font-semibold no-underline hover:bg-hover', x.perigo ? 'text-bad-ink hover:text-bad-ink' : 'text-ink hover:text-ink');
            const conteudo = (
              <>
                <Icon name={x.icone} size={18} />
                {x.rotulo}
              </>
            );
            return (
              <li key={x.chave}>
                {x.para ? (
                  <Link to={x.para} className={classes}>
                    {conteudo}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={classes}
                    onClick={() => {
                      setAberto(false);
                      x.acao?.();
                    }}
                  >
                    {conteudo}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

/**
 * Uma etapa do quadro. No computador e no tablet deitado, a coluna rola sozinha, sem barra à
 * vista, e a página fica parada: o título e a contagem ficam no topo. No celular, as etapas ficam
 * uma embaixo da outra e a página rola normalmente.
 */
const ETIQUETA: Partial<Record<Tone, string>> = {
  warning: 'bg-warn-bg text-warn-ink',
  info: 'bg-info-bg text-info-ink',
  success: 'bg-ok-bg text-ok-ink',
  neutral: 'bg-chip text-body',
};

/** No quadro, só a confirmação é botão cheio; o preparo em verde suave; o resto, neutro. */
const VARIANTE_NO_QUADRO: Partial<Record<Order['stage'], 'dark' | 'successSoft' | 'secondary'>> = { aguardando: 'dark', preparo: 'successSoft', pronto: 'secondary', entrega: 'secondary' };

function ColunaDoQuadro({ titulo, tone, total, children }: { titulo: string; tone: Tone; total: number; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex min-w-0 flex-col gap-3 lg:min-h-0">
      {/* A etapa é uma etiqueta colorida; a coluna não tem fundo, os cartões ficam sobre a página. */}
      <div className="flex flex-none items-center justify-between gap-2 px-0.5">
        <h2 className={cx('m-0 inline-flex items-center gap-2 rounded-full px-3 py-1 text-14 font-semibold', ETIQUETA[tone])}>
          <Dot tone={tone} className="size-[8px]" />
          {titulo}
        </h2>
        <span className="text-14 font-semibold text-support tabular-nums">{total}</span>
      </div>
      {/* Celular: os pedidos da etapa deslizam para o lado, e o próximo aparece pela metade na borda. */}
      <div className="no-scrollbar flex min-h-0 flex-1 gap-3 max-md:-mx-4 max-md:items-start max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 max-md:overflow-x-auto max-md:px-4 max-md:pb-1 max-md:[&>*]:w-[86%] max-md:[&>*]:max-w-[340px] max-md:[&>*]:flex-none max-md:[&>*]:snap-start md:-mx-1 md:flex-col md:px-1 md:pb-1 lg:overflow-y-auto lg:overscroll-contain">
        {children}
      </div>
    </section>
  );
}

/** Entre 768 e 1023 px: o quadro não cabe em quatro colunas e a tela fica na tabela. */
function useTelaMedia() {
  const consulta = '(min-width: 768px) and (max-width: 1023.98px)';
  const [media, setMedia] = useState(() => typeof window !== 'undefined' && window.matchMedia(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia(consulta);
    const mudar = () => setMedia(m.matches);
    m.addEventListener('change', mudar);
    return () => m.removeEventListener('change', mudar);
  }, []);
  return media;
}

