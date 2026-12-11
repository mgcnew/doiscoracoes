import type { Acompanhamento } from '@/domain/cardapio';
import type { Fidelidade } from '@/domain/fidelidade';

export interface Conquista {
  chave: string;
  tipo: 'adesivo' | 'trofeu';
  id: string;
  ano?: number;
  /** Quantos deste adesivo o cliente tem contando com este (2 em diante: repetida). */
  vezes: number;
}

const VISTAS = 'dc.cardapio.conquistas.vistas';
/** FID-004: o que cada pedido deste celular rendeu e já foi comemorado, pelo número do pedido. */
const DO_PEDIDO = 'dc.cardapio.conquistas.doPedido';

function lerJson<T>(chave: string, vazio: T): T {
  try {
    const v = window.localStorage.getItem(chave);
    return v ? (JSON.parse(v) as T) : vazio;
  } catch {
    return vazio;
  }
}
function gravarJson(chave: string, v: unknown) {
  try {
    window.localStorage.setItem(chave, JSON.stringify(v));
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
}
type Rendido = Record<string, { adesivo: string | null; trofeus: string[] }>;

/**
 * FID-002: o que este celular ainda não comemorou. Na primeira vez (celular sem registro),
 * comemora só o adesivo mais novo, para não abrir com uma fila de conquistas antigas.
 * Marca tudo como visto ao ler.
 */
export function novasConquistas(f: Fidelidade): Conquista[] {
  if (!f.nome) return [];
  let vistas: Set<string> | null = null;
  try {
    const salvo = window.localStorage.getItem(VISTAS);
    if (salvo) vistas = new Set(JSON.parse(salvo) as string[]);
  } catch {
    return [];
  }
  const antigos = f.adesivos.toReversed();
  const adesivos = antigos.map((a, i): Conquista => ({
    chave: `a:${a.pedido}`,
    tipo: 'adesivo',
    id: a.id,
    ...(a.ano && { ano: a.ano }),
    vezes: antigos.slice(0, i + 1).filter((x) => x.id === a.id).length,
  }));
  const trofeus = f.trofeus.filter((t) => t.conquistado).map((t): Conquista => ({ chave: `t:${t.id}`, tipo: 'trofeu', id: t.id, vezes: 1 }));
  const todas = [...adesivos, ...trofeus];
  // FID-004: o que a tela do pedido já comemorou não comemora de novo.
  const naHora = new Set(lerJson<string[]>(COMEMORADAS, []));
  gravarJson(VISTAS, todas.map((c) => c.chave));
  if (!vistas) return adesivos.slice(-1).filter((c) => !naHora.has(c.chave));
  return todas.filter((c) => !vistas.has(c.chave) && !naHora.has(c.chave));
}

const COMEMORADAS = 'dc.cardapio.conquistas.naHora';

/**
 * FID-004: a comemoração na tela do pedido, assim que ele é feito. Cada conquista do pedido
 * comemora uma vez; `album` (se já lido) diz se o adesivo é repetido.
 */
export function conquistasDoPedidoNovas(a: Acompanhamento, album: Fidelidade | null): Conquista[] {
  const c = a.conquistas;
  if (!c || (!c.adesivo && !c.trofeus.length)) return [];
  const rendido = lerJson<Rendido>(DO_PEDIDO, {});
  if (rendido[a.numero]) return [];
  rendido[a.numero] = { adesivo: c.adesivo?.id ?? null, trofeus: c.trofeus };
  gravarJson(DO_PEDIDO, rendido);
  const lista: Conquista[] = [
    ...(c.adesivo
      ? [{ chave: `a:${a.numero}`, tipo: 'adesivo' as const, id: c.adesivo.id, ...(c.adesivo.ano && { ano: c.adesivo.ano }), vezes: (album?.adesivos.filter((x) => x.id === c.adesivo?.id && x.pedido !== a.numero).length ?? 0) + 1 }]
      : []),
    ...c.trofeus.map((id): Conquista => ({ chave: `t:${id}`, tipo: 'trofeu', id, vezes: 1 })),
  ];
  gravarJson(COMEMORADAS, [...lerJson<string[]>(COMEMORADAS, []), ...lista.map((x) => x.chave)].slice(-200));
  return lista;
}

export interface Perda {
  numero: number;
  adesivo: string;
  motivo: 'recusado' | 'cancelado' | 'abaixo';
}

/**
 * FID-004: o adesivo comemorado que o pedido perdeu (recusado, cancelado ou com itens
 * cancelados que o deixaram abaixo de R$ 40). Avisa uma vez e esquece.
 */
export function perdaDoPedido(a: Acompanhamento): Perda | null {
  const rendido = lerJson<Rendido>(DO_PEDIDO, {});
  const antes = rendido[a.numero];
  if (!antes?.adesivo || !a.conquistas || a.conquistas.adesivo) return null;
  rendido[a.numero] = { adesivo: null, trofeus: [] };
  gravarJson(DO_PEDIDO, rendido);
  return { numero: a.numero, adesivo: antes.adesivo, motivo: a.etapa === 'recusado' || a.etapa === 'cancelado' ? a.etapa : 'abaixo' };
}
