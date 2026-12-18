import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button, ErrorState, Icon, IconButton, Modal, SelectField, Stepper, TextField, buttonClasses, useToast } from '@/components/ui';
import { Page } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { useOrders } from '@/hooks/useOrders';
import { useConexao } from '@/hooks/conexao';
import { useRascunho } from '@/hooks/useRascunho';
import { AvisoRascunho } from '../pedidos/AvisoRascunho';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { contaLinhas, type Mesa, type Order, type OrderItem } from '@/domain/pedidos';
import { tem } from '@/domain/user';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useCarregando } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import type { CatalogCat, CatalogProduct } from '@/domain/catalogo';
import { PesoModal } from '../pedidos/PesoModal';
import { MesaDesenho } from './MesaDesenho';
import { useAcabou } from '../pedidos/useAcabou';
import { imprimirPreContaAqui } from '../pedidos/contaNoPdv';
import { usePreferenciasDoAparelho } from '@/lib/aparelho';
import { modelos } from '@/lib/perfisImpressao';
import { appAndroid } from '@/lib/aparelho';
import { textoKg, valorDoPeso } from '@/domain/peso';

/** Linha da conta da mesa; com a API, sabe de qual pedido e item veio (para cancelar). */
type LinhaDaConta = { descricao: string; valor: number; status?: OrderItem['status']; pedido?: number; item?: OrderItem };

/** Pedidos da comanda aberta de uma mesa (com a API, os servidos continuam até o pagamento). */
const pedidosDaMesa = (orders: Order[], n: number) => orders.filter((o) => o.mesa === n && o.stage !== 'recusado' && o.stage !== 'cancelado');

/** Garçom: mapa de mesas (artboard celular 390), adaptado a telas maiores. */
/**
 * O último mapa visto: voltar à tela mostra as mesas na hora e atualiza por trás (sem esqueleto).
 * Vale enquanto a página estiver aberta.
 */
let ultimoMapa: Mesa[] | null = null;

/**
 * Mapa do salão. As mesas são buscadas já na entrada, junto com os pedidos (antes era uma busca
 * depois da outra). Os pedidos mudando durante a busca não a descartam mais: o mapa é relido uma
 * vez quando ela termina.
 */
export function MesasPage() {
  const carregando = useCarregando(services.pedidos);
  const load = useCallback(() => services.pedidos.mesas(), []);
  const res = useResource(load);
  // O mapa acompanha os pedidos: pronto para servir, pediu a conta e total com serviço.
  const orders = useOrders();
  const { reload, status } = res;
  const primeira = useRef(true);
  const pendente = useRef(false);
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    if (services.auth.demo) return;
    if (status === 'loading') pendente.current = true;
    else reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders]);
  useEffect(() => {
    if (status === 'ready' && pendente.current) {
      pendente.current = false;
      reload();
    }
  }, [status, reload]);

  const dados = res.data;
  useEffect(() => {
    if (dados) ultimoMapa = dados;
  }, [dados]);
  const mesas = res.status === 'ready' ? res.data : ultimoMapa;
  if (mesas && !carregando) return <MapaMesas mesas={mesas} />;
  if (res.status === 'error') return <Page className="max-w-[960px]"><ErrorState title="As mesas não carregaram" onRetry={res.reload} /></Page>;
  return <EsqueletoPagina formato="cartoes" titulo="Mesas" />;
}

/** MES-003: "42 min", "1h05" (há quanto tempo a mesa abriu). */
function tempoAberta(iso: string | null | undefined, agora: number): string | null {
  if (!iso) return null;
  const min = Math.max(0, Math.floor((agora - Date.parse(iso)) / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

/** O relógio do mapa, de minuto em minuto, para o tempo das mesas andar sozinho. */
function useAgora(intervalo = 30_000): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), intervalo);
    return () => clearInterval(t);
  }, [intervalo]);
  return agora;
}

function MapaMesas({ mesas }: { mesas: Mesa[] }) {
  const user = useUser();
  const agora = useAgora();
  const orders = useOrders();
  const navigate = useNavigate();
  const toast = useToast();

  return (
    <Page className="max-w-[960px]">
      <header className="flex flex-col">
        <span className="text-14 text-support">
          {user.name}, {user.roleLabel.toLowerCase()}
        </span>
        <h1 className="m-0 font-display text-26 font-semibold">Mesas</h1>
      </header>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-13 text-body">
        <Legend cor="bg-[#D9D2CF]" label="Livre" />
        <Legend cor="bg-info" label="Ocupada" />
        <Legend cor="bg-[#D49A2A]" label="Pediu a conta" />
        <span className="flex items-center gap-1.5">
          <Selo tipo="pronto" />
          para servir
        </span>
        <span className="flex items-center gap-1.5">
          <Selo tipo="garcom" />
          pelo QR da mesa
        </span>
      </div>
      {/* Modelo C (12/12/2026): as mesas direto no salão, sem cartão, como uma planta compacta. */}
      <div className="grid grid-cols-3 gap-x-2 gap-y-3 min-[560px]:grid-cols-4 lg:grid-cols-6">
        {mesas.map((m) => {
          // Com a API, a mesa está ocupada enquanto a comanda tiver pedidos, servidos ou não (D-10).
          const daComanda = services.auth.demo ? [] : pedidosDaMesa(orders, m.n);
          const order = services.auth.demo ? orders.find((o) => o.mesa === m.n && o.stage !== 'concluido' && o.stage !== 'recusado') : daComanda[0];
          const estado = !services.auth.demo
            ? daComanda.length ? (m.estado === 'conta' ? 'conta' : 'ocupada') : 'livre'
            : order ? (m.estado === 'conta' ? 'conta' : 'ocupada') : m.pedidoId && orders.some((o) => o.id === m.pedidoId) ? 'livre' : m.estado;
          const total = !services.auth.demo ? daComanda.reduce((t, o) => t + o.total, 0) : order ? order.total : m.total;
          // MES-002 (b): o total com serviço é o que a conta cobra; o mapa mostra os dois.
          const comServico = m.totalComServico ?? total;
          // UX-34: pedido pronto na cozinha esperando o garçom levar.
          const prontos = services.auth.demo ? (m.prontos ?? 0) : daComanda.filter((o) => o.stage === 'pronto').length;
          // Na mesa ocupada, o total; com a conta pedida, o que a conta cobra (com o serviço, MES-002 b).
          const valor = estado === 'conta' ? (comServico ?? 0) : (total ?? 0);
          const tempo = estado === 'livre' ? null : tempoAberta(m.abertaEm, agora);
          return (
            <div key={m.n} className="flex min-w-0 flex-col">
            <button
              type="button"
              aria-label={`Mesa ${m.n}, ${estado === 'livre' ? 'livre' : estado === 'conta' ? 'pediu a conta, ' + brl(valor) : 'ocupada, ' + brl(valor)}${tempo ? `, aberta há ${tempo}` : ''}${prontos ? ', pronto para servir' : ''}${m.garcom ? ', chamou o garçom' : ''}`}
              onClick={() => {
                if (order) navigate(`/mesas/${m.n}`);
                else if (estado === 'livre') navigate(`/pedidos/novo?mesa=${m.n}`);
                else toast.show({ message: `Mesa ${m.n}: o design não detalha os itens desta mesa.`, actionLabel: 'Ok' });
              }}
              className="relative flex min-h-[88px] flex-col items-center gap-0.5 rounded-14 border-0 bg-transparent px-1 pt-3 pb-1.5 hover:bg-hover"
            >
              {/* MES-003: a mesa desenhada no formato dela; a cor das cadeiras diz o estado. */}
              <span className="block w-full max-w-[104px]">
                <MesaDesenho n={m.n} estado={estado} formato={{ formato: m.formato, lugares: m.lugares }} />
              </span>
              {/* Livre não tem texto: a cor e o desenho já dizem. A linha fica reservada para a grade alinhar. */}
              <span aria-hidden className="flex min-h-5 flex-wrap items-center justify-center gap-x-1.5 text-13 leading-tight whitespace-nowrap">
                {estado !== 'livre' && (
                  <>
                    <strong className={cx('font-semibold tabular-nums', estado === 'conta' ? 'text-warn-ink' : 'text-ink-2')}>{brl(valor)}</strong>
                    {tempo && (
                      <span className="flex items-center gap-0.5 text-12 text-meta">
                        <Icon name="relogio" size={12} />
                        {tempo}
                      </span>
                    )}
                  </>
                )}
              </span>
              {(prontos > 0 || m.garcom) && (
                <span aria-hidden className="absolute top-0 left-1/2 flex -translate-x-1/2 -translate-y-1/3 gap-1">
                  {prontos > 0 && <Selo tipo="pronto" />}
                  {m.garcom && <Selo tipo="garcom" />}
                </span>
              )}
            </button>
            {order && estado === 'ocupada' && tem(user, 'ped_criar') && (
              <Link
                to={`/pedidos/novo?mesa=${m.n}`}
                aria-label={`Adicionar itens à mesa ${m.n}`}
                className="mx-auto flex h-11 w-full max-w-24 items-center justify-center rounded-12 bg-wine-50 text-wine md:hidden"
              >
                <Icon name="novo" size={22} />
              </Link>
            )}
            </div>
          );
        })}
      </div>
    </Page>
  );
}

/** MES-003: os selos em cima da mesa, com ícone e texto (não só a cor). O do garçom pulsa de leve. */
function Selo({ tipo }: { tipo: 'pronto' | 'garcom' }) {
  return tipo === 'pronto' ? (
    <span className="flex items-center gap-1 rounded-full bg-ok px-2 py-0.5 text-11 font-bold whitespace-nowrap text-white shadow-sm">
      <Icon name="ok" size={12} />
      Pronto
    </span>
  ) : (
    <span className="flex items-center gap-1 rounded-full bg-wine px-2 py-0.5 text-11 font-bold whitespace-nowrap text-white shadow-sm motion-safe:animate-[dc-pulse_1.6s_ease-in-out_infinite]">
      <Icon name="sino" size={12} />
      Chamou
    </span>
  );
}

function Legend({ cor, label }: { cor: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={cx('h-2.5 w-4 rounded-full', cor)} />
      {label}
    </span>
  );
}

type Draft = OrderItem & { id: string };

/** Pedido aberto de uma mesa: itens enviados, itens novos e "pediu a conta". */
export function MesaPage() {
  const { n } = useParams();
  const user = useUser();
  return <ComandaDaMesa key={user.id + ':' + n} />;
}

function ComandaDaMesa() {
  const { n } = useParams();
  const orders = useOrders();
  const toast = useToast();
  const loadCatalogo = useCallback(() => services.catalogo.getCatalogo(), []);
  const bruto = useResource(loadCatalogo).data;
  const catalogo = bruto && { ...bruto, produtos: bruto.produtos.filter(p => !p.canaisVenda || p.canaisVenda.includes('salao')) };
  // As mesas do salão vêm das Configurações (não são sempre 12).
  const loadMesas = useCallback(() => services.pedidos.mesas(), []);
  const mapa = useResource(loadMesas);
  const numeros = (mapa.data ?? []).map((m) => m.n);
  const estaMesa = mapa.data?.find((m) => m.n === Number(n));
  const [pedindoConta, setPedindoConta] = useState(false);
  const { modoPdv, impressao, rawModelo, windows } = usePreferenciasDoAparelho();
  const [usarCaixa, setUsarCaixa] = useState(false);
  const android = impressao === 'rawbt' && rawModelo;
  const imprimirAqui = android ? !usarCaixa : modoPdv || (impressao === 'windows' && !!windows?.mapa);
  const acabou = useAcabou();
  const user = useUser();
  const navigate = useNavigate();
  const daComanda = services.auth.demo ? [] : pedidosDaMesa(orders, Number(n));
  const order = services.auth.demo ? orders.find((o) => o.mesa === Number(n) && o.stage !== 'concluido' && o.stage !== 'recusado') : daComanda[0];
  const podeCancelar = !services.auth.demo && tem(user, 'ped_cancel');
  const [cancelando, setCancelando] = useState<{ pedido: number; itemId: string; nome: string; max: number } | null>(null);
  const [mudando, setMudando] = useState(false);
  const [levando, setLevando] = useState<{ pedido: number; itemId: string; nome: string; max: number } | null>(null);
  const [view, setView] = useState<'mesa' | 'add'>('mesa');
  const [extra, setExtra] = useState<Draft[]>([]);
  const online = useConexao();
  const [enviando, setEnviando] = useState(false);
  const rascunho = useRascunho(user.id + ':extras-' + n, extra.length && order ? { pedido: order.id, extra } : null);
  const anterior = rascunho.anterior?.dados;
  const mesmaConta = anterior && (services.auth.demo ? order?.id === anterior.pedido : daComanda.some(p => p.id === anterior.pedido));
  const produto = (e: Draft) => catalogo?.produtos.find(p => p.id === (e.ref ?? e.id));
  const indisponivel = (e: Draft) => {
    const p = produto(e);
    return !p || p.flag === 'indisp' || acabou.acabou(p.id);
  };
  const [cat, setCat] = useState<CatalogCat | null>(null);
  const [pesando, setPesando] = useState<CatalogProduct | null>(null);

  if (!order) {
    return (
      <Page className="max-w-[720px]">
        <p className="m-0 text-body">Mesa {n} não tem pedido aberto.</p>
        <Link to="/mesas" className={buttonClasses('secondary', 'md', false, 'self-start')}>
          Voltar para mesas
        </Link>
      </Page>
    );
  }

  const nNew = extra.reduce((t, e) => t + e.q, 0);
  const sumNew = extra.reduce((t, e) => t + e.q * (e.preco ?? 0), 0);
  const add = (id: string, nome: string, preco: number) =>
    setExtra((x) => (x.some((e) => e.id === id) ? x.map((e) => (e.id === id ? { ...e, q: e.q + 1 } : e)) : [...x, { id, q: 1, nome, preco }]));

  const send = async () => {
    if (!online || !navigator.onLine || enviando || !extra.length || extra.some(indisponivel) || !rascunho.iniciar()) return;
    setEnviando(true);
    try {
      await services.pedidos.addItems(order.id, extra.map(({ id, q, nome, preco, ref, pesoGramas }) => ({ q, nome, preco, status: 'cozinha', ref: ref ?? id, ...(pesoGramas && { pesoGramas }) })));
      rascunho.concluir();
      setExtra([]);
      toast.show({ message: `Itens da mesa ${n} enviados.` });
    } catch (e) {
      rascunho.falhou(e);
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível enviar. Tente de novo.' });
    } finally {
      setEnviando(false);
    }
  };

  if (view === 'add') {
    // Todas as categorias do cardápio (antes só pizzas e bebidas); a comida por peso pede o peso.
    const categorias = (catalogo?.categorias ?? []).filter((c) => catalogo?.produtos.some((p) => p.cat === c.id));
    const atual = cat ?? categorias[0]?.id ?? 'G';
    const products = (catalogo?.produtos ?? []).filter((p) => p.cat === atual && p.flag !== 'indisp' && !acabou.acabou(p.id));
    return (
      <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col">
        <div className="flex items-center gap-1 px-2 py-2.5">
          <IconButton icon="chevronEsquerda" label="Voltar para a mesa" className="border-0 bg-transparent" iconSize={22} onClick={() => setView('mesa')} />
          <h1 className="m-0 font-display text-22 font-semibold">Adicionar na mesa {n}</h1>
        </div>
        <div role="group" aria-label="Categorias" className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-2">
          {categorias.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === atual}
              onClick={() => setCat(id)}
              className={cx('h-10 flex-none rounded-full border px-4 text-14 whitespace-nowrap', id === atual ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface text-ink')}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-col px-4 pb-28">
          {products.map((p) => {
            const q = extra.find((e) => e.id === p.id)?.q ?? 0;
            return (
              <div key={p.id} className="flex items-center gap-3 border-b border-line-2 py-3">
                <span className="flex flex-1 flex-col">
                  <span className="font-semibold">{p.nome}</span>
                  <span className="text-14 text-body">
                    {brl(p.preco)}
                    {p.porPeso && ' o quilo'}
                  </span>
                </span>
                {acabou.pode && (
                  <button type="button" aria-label={`${p.nome} acabou`} onClick={() => void acabou.marcar(p)} className="h-12 rounded-12 border-0 bg-transparent px-2 text-13 font-semibold text-meta hover:text-bad-ink">
                    Acabou
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Adicionar ${p.nome}`}
                  onClick={() => (p.porPeso ? setPesando(p) : add(p.id, p.nome, p.preco))}
                  className={cx('h-12 min-w-12 rounded-12 text-20 font-bold', q ? 'border-0 bg-wine text-white' : 'border-[1.5px] border-wine bg-surface text-wine')}
                >
                  {q || '+'}
                </button>
              </div>
            );
          })}
        </div>
        {pesando && (
          <PesoModal
            nome={pesando.nome}
            precoKg={pesando.preco}
            onClose={() => setPesando(null)}
            onConfirm={(gramas) => {
              const p = pesando;
              setPesando(null);
              setExtra((x) => [...x, { id: `peso-${p.id}-${x.length}`, ref: p.id, q: 1, nome: `${p.nome}, ${textoKg(gramas)}`, preco: valorDoPeso(p.preco, gramas), pesoGramas: gramas }]);
            }}
          />
        )}
        <div className="sticky bottom-[84px] mx-3 mb-5 md:bottom-5">
          <button type="button" onClick={() => setView('mesa')} className="h-14 w-full rounded-16 border-0 bg-ink text-16 font-semibold text-white">
            {nNew ? `Voltar para a mesa com ${nNew} ${nNew === 1 ? 'item novo' : 'itens novos'}` : 'Voltar para a mesa'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col">
      <AvisoRascunho
        titulo={anterior && `Itens da mesa ${n} · pedido #${anterior.pedido}`}
        bloqueado={!mesmaConta || !catalogo}
        erro={anterior && !mesmaConta ? 'A comanda desta mesa mudou. Confira os pedidos antes de descartar.' : undefined}
        pendente={rascunho.anterior?.pendente}
        retomar={() => {
          if (!anterior || !mesmaConta || !catalogo) return;
          setExtra(anterior.extra.map(e => {
            const p = produto(e);
            if (!p) return e;
            return { ...e, nome: e.pesoGramas ? e.nome : p.nome, preco: e.pesoGramas ? valorDoPeso(p.preco, e.pesoGramas) : p.preco };
          }));
          rascunho.retomar();
        }}
        descartar={rascunho.descartar} incerto={rascunho.incerto} conferir={rascunho.conferir} falha={rascunho.falha}
      />
      <div className="flex items-center gap-1 px-2 py-2.5">
        <Link to="/mesas" aria-label="Voltar para mesas" className="flex size-11 items-center justify-center text-ink hover:text-ink">
          <Icon name="chevronEsquerda" size={22} />
        </Link>
        <div className="flex flex-col">
          <h1 className="m-0 font-display text-24 font-semibold">Mesa {n}</h1>
          <span className="text-13 text-support">
            {services.auth.demo || daComanda.length === 1 ? `Pedido #${order.id}, aberta às ${order.hora}` : `${daComanda.length} pedidos, desde ${daComanda[0]?.hora ?? ''}`}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-3 px-4 pb-6">
        <section className="rounded-16 border border-line bg-surface px-3.5 py-1.5">
          {(services.auth.demo
            ? contaLinhas(order)
            : daComanda.flatMap((o) => o.itens.map<LinhaDaConta>((i) => ({ descricao: `${i.q}x ${i.nome}`, valor: (i.preco ?? 0) * i.q, status: i.status, pedido: o.id, item: i })))
          ).map((l: LinhaDaConta, i) => (
            <div key={i} className="flex items-center gap-2.5 border-b border-line-3 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{l.descricao}</span>
                <span className={cx('text-13', l.status === 'servido' ? 'text-ok-ink' : 'text-info-ink')}>{l.status === 'servido' ? 'Servido' : 'Na cozinha'}</span>
              </span>
              <strong className="font-semibold whitespace-nowrap">{brl(l.valor)}</strong>
              {podeCancelar && l.item?.itemId && l.pedido != null && (
                <IconButton
                  icon="lixeira"
                  size={40}
                  iconSize={16}
                  className="rounded-10 text-body"
                  label={`Cancelar ${l.item.nome}`}
                  onClick={() => l.item && l.pedido != null && setCancelando({ pedido: l.pedido, itemId: l.item.itemId ?? '', nome: l.item.nome, max: l.item.q })}
                />
              )}
              {podeCancelar && l.item?.itemId && l.pedido != null && (
                <IconButton
                  icon="mesas"
                  size={40}
                  iconSize={16}
                  className="rounded-10 text-body"
                  label={`Levar ${l.item.nome} para outra mesa`}
                  onClick={() => l.item && l.pedido != null && setLevando({ pedido: l.pedido, itemId: l.item.itemId ?? '', nome: l.item.nome, max: l.item.q })}
                />
              )}
            </div>
          ))}
          {extra.map((e, i) => (
            <div key={e.id} className="flex items-center gap-2.5 border-b border-line-3 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">
                  {e.q}x {e.nome}
                </span>
                <span className="text-13 font-semibold text-warn-ink">{indisponivel(e) ? 'Indisponível · remova para continuar' : 'Ainda não enviado'}</span>
              </span>
              <strong className="font-semibold whitespace-nowrap">{brl((e.preco ?? 0) * e.q)}</strong>
              <IconButton icon="fechar" size={40} iconSize={16} className="rounded-10 text-body" label={`Remover ${e.nome}`} onClick={() => setExtra(extra.filter((_, j) => j !== i))} />
            </div>
          ))}
          <div className="flex justify-between pt-3">
            <strong className="font-semibold">Total dos itens</strong>
            <strong className="font-display text-22 font-semibold">{brl((services.auth.demo ? order.total : daComanda.reduce((t, o) => t + o.total, 0)) + sumNew)}</strong>
          </div>
          {/* MES-002 (b): o que a conta cobra, com a taxa de serviço; é o que o garçom fala ao cliente. */}
          {estaMesa?.totalComServico !== undefined && estaMesa.totalComServico !== estaMesa.total ? (
            <div className="flex justify-between pb-3 text-15">
              <span className="text-body">Com o serviço</span>
              <strong className="font-semibold">{brl(estaMesa.totalComServico)}</strong>
            </div>
          ) : (
            <div className="pb-3" />
          )}
        </section>
        <button
          type="button"
          onClick={() => setView('add')}
          className="flex h-[52px] items-center justify-center gap-2 rounded-14 border-[1.5px] border-wine bg-surface font-bold text-wine"
        >
          <Icon name="novo" size={20} />
          Adicionar itens
        </button>
        {android && <label className="flex flex-col gap-1 text-14 font-semibold">
          Destino da pré-conta
          <select className="w-full min-w-0 rounded-12 border border-field bg-surface p-3" value={usarCaixa ? 'caixa' : 'aqui'}
            disabled={pedindoConta} onChange={e => setUsarCaixa(e.target.value === 'caixa')}>
            <option value="aqui">{modelos[android]} · {appAndroid ? 'Impressão direta' : 'RawBT'}</option>
            <option value="caixa">Fila do caixa</option>
          </select>
        </label>}
        <button
          type="button"
          disabled={pedindoConta}
          onClick={async () => {
            setPedindoConta(true);
            try {
              if (imprimirAqui) {
                if (!await imprimirPreContaAqui(Number(n))) return;
              } else await services.pedidos.pedirConta(Number(n));
              mapa.reload();
              toast.show({ message: services.auth.demo || imprimirAqui ? `Mesa ${n} marcada: pediu a conta.` : `Mesa ${n} marcada: pré-conta enviada à fila do caixa.` });
            } catch (e) {
              toast.show({ message: e instanceof Error ? e.message : 'Não foi possível marcar a mesa.' });
            } finally {
              setPedindoConta(false);
            }
          }}
          className={buttonClasses('secondary', 'md', true, 'h-12')}
        >
          {estaMesa?.estado === 'conta' ? 'Imprimir a pré-conta de novo' : 'Mesa pediu a conta'}
        </button>
        {tem(user, 'cx_proprio') && !modoPdv && (
          <Link to={`/pedidos/${order.id}/pagamento`} className={buttonClasses('quiet', 'md', true, 'h-12')}>
            Receber pagamento
          </Link>
        )}
        {podeCancelar && (
          <button type="button" onClick={() => setMudando(true)} className={buttonClasses('quiet', 'md', true, 'h-12')}>
            Mudar de mesa
          </button>
        )}
      </div>
      {nNew > 0 && (
        <div className="sticky bottom-[84px] border-t border-line bg-surface px-4 pt-3 pb-4 md:bottom-0 md:pb-6">
          <button type="button" disabled={!online || enviando || rascunho.incerto || extra.some(indisponivel)} onClick={() => void send()} className="h-14 w-full rounded-14 border-0 bg-wine text-17 font-bold text-white disabled:opacity-60">
            {!online ? 'Sem conexão' : enviando ? 'Enviando…' : `Enviar ${nNew} ${nNew === 1 ? 'item' : 'itens'} para a cozinha`}
          </button>
        </div>
      )}
      <CancelarItem alvo={cancelando} onClose={() => setCancelando(null)} />
      <LevarItem alvo={levando} de={Number(n)} mesas={numeros} onClose={() => setLevando(null)} />
      <MudarDeMesa
        mesas={numeros}
        aberto={mudando}
        de={Number(n)}
        ocupadas={orders.filter((o) => o.mesa != null && o.stage !== 'recusado' && o.stage !== 'cancelado').map((o) => o.mesa as number)}
        onClose={() => setMudando(false)}
        onMudou={(para) => {
          setMudando(false);
          navigate(`/mesas/${para}`);
        }}
      />
    </div>
  );
}

/** C-Q03: cancelar unidades de um item já enviado, com motivo (fica no histórico do pedido). */
function CancelarItem({ alvo, onClose }: { alvo: { pedido: number; itemId: string; nome: string; max: number } | null; onClose: () => void }) {
  const toast = useToast();
  const [qtd, setQtd] = useState(1);
  const [motivo, setMotivo] = useState('');
  const fechar = () => {
    setQtd(1);
    setMotivo('');
    onClose();
  };
  return (
    <Modal
      open={!!alvo}
      onClose={fechar}
      title={`Cancelar ${alvo?.nome ?? ''}?`}
      width={420}
      variant="dialog"
      footer={
        <>
          <Button onClick={fechar}>Voltar</Button>
          <Button
            variant="danger"
            disabled={!motivo.trim()}
            onClick={async () => {
              if (!alvo) return;
              try {
                await services.pedidos.cancelarItem(alvo.pedido, alvo.itemId, qtd, motivo.trim());
                toast.show({ message: `${qtd}x ${alvo.nome} cancelado.` });
                fechar();
              } catch (e) {
                toast.show({ message: e instanceof Error ? e.message : 'Não foi possível cancelar.' });
              }
            }}
          >
            Cancelar {qtd > 1 ? `${qtd} unidades` : 'item'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {alvo && alvo.max > 1 && <Stepper label="Quantas" value={qtd} min={1} max={alvo.max} onChange={setQtd} />}
        <TextField label="Motivo" value={motivo} placeholder="Ex.: pediu errado" onChange={(e) => setMotivo(e.target.value)} />
      </div>
    </Modal>
  );
}

/** D-10, PED-002 (e): leva unidades de um item para outra mesa (abre a comanda dela, se preciso). */
function LevarItem({ alvo, de, mesas, onClose }: { alvo: { pedido: number; itemId: string; nome: string; max: number } | null; de: number; mesas: number[]; onClose: () => void }) {
  const toast = useToast();
  const [qtd, setQtd] = useState(1);
  const [para, setPara] = useState('');
  const fechar = () => {
    setQtd(1);
    setPara('');
    onClose();
  };
  return (
    <Modal
      open={!!alvo}
      onClose={fechar}
      title={`Levar ${alvo?.nome ?? ''} para outra mesa`}
      width={420}
      variant="dialog"
      footer={
        <>
          <Button onClick={fechar}>Voltar</Button>
          <Button
            variant="primary"
            disabled={!para}
            onClick={async () => {
              if (!alvo) return;
              try {
                await services.pedidos.transferirItem(alvo.pedido, alvo.itemId, qtd, Number(para));
                toast.show({ message: `${qtd}x ${alvo.nome} foi para a mesa ${para}.` });
                fechar();
              } catch (e) {
                toast.show({ message: e instanceof Error ? e.message : 'Não foi possível levar o item.' });
              }
            }}
          >
            Levar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-14 text-body">Sai da conta desta mesa e entra na outra pelo mesmo preço. A cozinha é avisada se ainda estiver preparando.</p>
        {alvo && alvo.max > 1 && <Stepper label="Quantas" value={qtd} min={1} max={alvo.max} onChange={setQtd} />}
        <SelectField
          label="Para a mesa"
          value={para}
          onChange={(e) => setPara(e.target.value)}
          options={[{ value: '', label: 'Escolha a mesa' }, ...mesas.filter((m) => m !== de).map((m) => ({ value: String(m), label: `Mesa ${m}` }))]}
        />
      </div>
    </Modal>
  );
}

/** D-10: os clientes mudaram de mesa; a comanda inteira vai junto. Juntar com mesa ocupada soma as duas. */
function MudarDeMesa({ aberto, de, mesas, ocupadas, onClose, onMudou }: { aberto: boolean; de: number; mesas: number[]; ocupadas: number[]; onClose: () => void; onMudou: (para: number) => void }) {
  const toast = useToast();
  const [para, setPara] = useState('');
  const [motivo, setMotivo] = useState('');
  const opcoes = mesas.filter((m) => m !== de);
  return (
    <Modal
      open={aberto}
      onClose={onClose}
      title={`Mudar a mesa ${de}`}
      width={420}
      variant="dialog"
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button
            variant="primary"
            disabled={!para || !motivo.trim()}
            onClick={async () => {
              try {
                await services.pedidos.transferirMesa(de, Number(para), motivo.trim());
                toast.show({ message: `Comanda da mesa ${de} passou para a mesa ${para}.` });
                onMudou(Number(para));
              } catch (e) {
                toast.show({ message: e instanceof Error ? e.message : 'Não foi possível mudar de mesa.' });
              }
            }}
          >
            Mudar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <SelectField
          label="Para a mesa"
          value={para}
          onChange={(e) => setPara(e.target.value)}
          options={[{ value: '', label: 'Escolha a mesa' }, ...opcoes.map((m) => ({ value: String(m), label: ocupadas.includes(m) ? `Mesa ${m} (ocupada: junta as comandas)` : `Mesa ${m}` }))]}
        />
        <TextField label="Motivo" value={motivo} placeholder="Ex.: mudaram para a varanda" onChange={(e) => setMotivo(e.target.value)} />
      </div>
    </Modal>
  );
}
