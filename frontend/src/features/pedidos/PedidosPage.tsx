import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Avatar, Button, ButtonLink, Dot, FiltroResponsivo, Icon, Modal, SearchField, SelectField, TextField, Tooltip, useToast, type IconName } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useOrders } from '@/hooks/useOrders';
import { diaEHora, useAgora } from '@/hooks/useAgora';
import { useUser } from '@/app/session';
import { tem } from '@/domain/user';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { comandaHtml } from '@/domain/impressao';
import { imprimirHtml } from '@/lib/imprimir';
import { LIVE_STAGES, TYPE_TAG, isLive, matchesSearch, matchesType, nextStep, type Order, type TypeFilter } from '@/domain/pedidos';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useCarregando } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import { AlterarPedido } from './AlterarPedido';
import { iniciaisDe } from '@/domain/equipe';

const FILTERS: Array<{ value: TypeFilter; label: string }> = [
  { value: 'todos', label: 'Todos' },
  { value: 'mesa', label: 'Mesa' },
  { value: 'balcao', label: 'Balcão' },
  { value: 'delivery', label: 'Delivery' },
];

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
  const [q, setQ] = useState(params.get('pedido') ?? '');
  const [refusing, setRefusing] = useState<Order | null>(null);
  const loadMotivos = useCallback(() => services.pedidos.motivosRecusa(), []);
  const motivos = useResource(loadMotivos).data ?? [];
  const [reason, setReason] = useState('');
  const motivo = reason || motivos[0] || '';

  const live = useMemo(() => orders.filter(isLive), [orders]);
  const visible = live.filter((o) => matchesType(o, filter) && matchesSearch(o, q));

  const [despachando, setDespachando] = useState<Order | null>(null);
  const loadEntregadores = useCallback(() => services.pedidos.entregadores(), []);
  const entregadores = useResource(loadEntregadores).data ?? [];
  const falhou = (e: unknown) => toast.show({ message: e instanceof Error ? e.message : 'Não foi possível concluir. Tente de novo.' });

  const advance = async (o: Order) => {
    // C-07: com a API, quem despacha escolhe o entregador (no protótipo vai sempre com o padrão).
    if (!services.auth.demo && o.tipo === 'delivery' && o.stage === 'pronto') return setDespachando(o);
    const step = nextStep(o);
    if (!step) return;
    if (step.irPara) return navigate(step.irPara);
    const before = { stage: o.stage, tempo: o.tempo, quem: o.quem, entregador: o.entregador };
    try {
      await services.pedidos.update(o.id, step.patch);
      toast.show({ message: step.message, undo: () => void services.pedidos.update(o.id, before).catch(falhou) });
    } catch (e) {
      falhou(e);
    }
  };

  const despachar = async (o: Order, entregador: { id: string; nome: string }) => {
    setDespachando(null);
    try {
      await services.pedidos.update(o.id, { stage: 'entrega', entregadorId: entregador.id, entregador: entregador.nome });
      toast.show({ message: `Pedido #${o.id} saiu para entrega com ${entregador.nome}.`, undo: () => void services.pedidos.update(o.id, { stage: 'pronto' }).catch(falhou) });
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

      {/* As quatro etapas sempre numa linha a partir do tablet: estreitam até 220 px e, se ainda não couber, o quadro rola para o lado. No celular, uma embaixo da outra. */}
      <div className="grid items-start gap-3.5 md:-mx-1 md:auto-cols-[minmax(220px,1fr)] md:grid-flow-col md:overflow-x-auto md:px-1 md:pb-1">
        {LIVE_STAGES.map((s) => {
          const cards = visible.filter((o) => o.stage === s.id);
          return (
            <section
              key={s.id}
              aria-label={s.title}
              className={cx('flex flex-col gap-2.5 rounded-18 p-3', s.id === 'aguardando' && cards.length ? 'bg-[#FBEFD9]' : 'bg-band')}
            >
              <div className="flex items-center justify-between gap-2 px-1 pt-0.5 pb-1">
                <h2 className="m-0 flex items-center gap-2 text-15 font-semibold">
                  <Dot tone={s.tone} className="size-[9px]" />
                  {s.title}
                </h2>
                <span className="text-14 font-semibold text-body">{cards.length}</span>
              </div>
              {cards.length === 0 && (
                <p className="m-0 rounded-12 border-[1.5px] border-dashed border-field px-2.5 py-[18px] text-center text-14 text-meta">
                  {q || filter !== 'todos' ? 'Nenhum pedido com esse filtro.' : s.empty}
                </p>
              )}
              {cards.map((o) => (
                <OrderCard
                  key={o.id}
                  order={o}
                  onAdvance={() => void advance(o)}
                  onRefuse={() => setRefusing(o)}
                  // FIN-001: cancelar exige permissão e motivo; na demonstração fica escondido.
                  onCancel={!services.auth.demo && tem(user, 'ped_cancel') && o.stage !== 'aguardando' ? () => setCancelando(o) : undefined}
                  onAlterar={podeAlterar && o.tipo !== 'mesa' ? () => setAlterandoId(o.id) : undefined}
                />
              ))}
            </section>
          );
        })}
      </div>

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
                  if (pago) {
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
        {entregadores.length === 0 ? (
          <p className="m-0 text-15 text-body">Nenhum entregador ativo. Cadastre em Usuários e permissões, com o perfil Entregador.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {entregadores.map((e) => (
              <Button key={e.id} className="h-14 justify-start gap-3" onClick={() => despachando && void despachar(despachando, e)}>
                <Avatar initials={iniciaisDe(e.nome)} tone="neutral" foto={e.foto} size={36} />
                {e.nome}
              </Button>
            ))}
          </div>
        )}
      </Modal>
    </Page>
  );
}

/** Ação de "Mais opções" no cartão: um botão ou um link para outra tela. */
interface Extra {
  chave: string;
  rotulo: string;
  icone: IconName;
  acao?: () => void;
  para?: string;
  perigo?: boolean;
}

function OrderCard({ order: o, onAdvance, onRefuse, onCancel, onAlterar }: { order: Order; onAdvance: () => void; onRefuse: () => void; onCancel?: () => void; onAlterar?: () => void }) {
  const step = nextStep(o);
  // À mostra só a mudança de etapa; o resto fica em "Mais opções", para o quadro caber na tela.
  const [aberto, setAberto] = useState(false);
  const extras: Extra[] = [];
  if (onAlterar) extras.push({ chave: 'alterar', rotulo: 'Alterar o pedido', icone: 'config', acao: onAlterar });
  if (o.tipo === 'mesa' && o.mesa != null) extras.push({ chave: 'mesa', rotulo: 'Abrir a mesa', icone: 'mesas', para: `/mesas/${o.mesa}` });
  // Mesa e balcão (PED-003) recebem pelo cartão; sem repetir quando a ação principal já é receber.
  if (o.tipo !== 'delivery' && (o.stage === 'preparo' || o.stage === 'pronto') && !step?.irPara) extras.push({ chave: 'pagar', rotulo: o.falta === 0 ? 'Ver a conta' : 'Receber pagamento', icone: 'dinheiro', para: `/pedidos/${o.id}/pagamento` });
  if (o.stage === 'preparo' || o.stage === 'pronto') extras.push({ chave: 'imprimir', rotulo: 'Reimprimir comanda', icone: 'imprimir', acao: () => void reimprimir(o) });
  if (onCancel) extras.push({ chave: 'cancelar', rotulo: 'Cancelar pedido', icone: 'lixeira', acao: onCancel, perigo: true });
  const listaId = `mais-${o.id}`;

  return (
    <article className="flex flex-col gap-2.5 rounded-14 border border-line bg-surface p-3.5">
      {/* Número e horário numa linha; as etiquetas embaixo, livres para quebrar sem cobrir o horário. */}
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <strong className="text-16 font-bold">#{o.id}</strong>
          <span className="text-13 whitespace-nowrap text-meta">{o.tempo}</span>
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
            <Button variant={step.primary ? 'primary' : 'secondary'} className="w-full min-w-0 px-3" onClick={onAdvance}>
              <span className="truncate">{step.label}</span>
            </Button>
          </Tooltip>
        </div>
      )}
      {extras.length > 0 && (
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls={listaId}
          onClick={() => setAberto((v) => !v)}
          className="-mb-1 flex h-9 items-center gap-1 self-start rounded-8 border-0 bg-transparent px-1 text-13 font-semibold text-support hover:text-ink"
        >
          {aberto ? 'Menos opções' : 'Mais opções'}
          <Icon name="chevronBaixo" size={16} className={cx('transition-transform', aberto && 'rotate-180')} />
        </button>
      )}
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

/** INT-003: se a comanda não saiu (papel acabou, impressora desligada), imprime de novo pelo quadro. */
function reimprimir(o: Order) {
  const itens = o.itens.filter((i) => i.q - (i.cancelados ?? 0) > 0).map((i) => ({ quantidade: i.q - (i.cancelados ?? 0), descricao: i.nome, observacao: i.obs ?? null }));
  return imprimirHtml(comandaHtml('novo', { numero: o.id, onde: o.onde, cliente: o.cliente ?? null, hora: o.hora, itens, observacao: null, aviso: 'Reimpressão' }), `Pedido #${o.id}`);
}
