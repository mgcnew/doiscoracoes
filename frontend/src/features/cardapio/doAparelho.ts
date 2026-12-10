import type { ItemCarrinho } from '@/domain/cardapio';

/**
 * CAR-004: meus pedidos e favoritos do cliente ficam só neste celular (decisão de 09/12/2026),
 * como os endereços (CLI-005): o cardápio continua sem mostrar nada pelo telefone (FIN-034).
 * Trocando de celular ou limpando os dados do navegador, começa do zero.
 */
export interface PedidoDoAparelho {
  /** A chave do pedido: serve para acompanhar a etapa. */
  chave: string;
  numero: number;
  modo: 'delivery' | 'retirada';
  /** Quando foi feito (ms). */
  em: number;
  total: number;
  /** Última etapa vista. */
  etapa: string;
  /** Para "Pedir de novo". */
  itens: ItemCarrinho[];
  /** "2× Meio Calabresa e meio Portuguesa, Tradicional". */
  resumo: string[];
}

const PEDIDOS = 'dc.cardapio.pedidos';
const CLIENTE = 'dc.cardapio.cliente';
const FAVORITOS = 'dc.cardapio.favoritos';
export const ETAPAS_FINAIS = ['concluido', 'recusado', 'cancelado'];

function ler<T>(chave: string, valido: (x: unknown) => boolean): T[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(chave) ?? '[]') as unknown;
    return Array.isArray(v) ? (v.filter(valido) as T[]) : [];
  } catch {
    return [];
  }
}
function gravar(chave: string, v: unknown): void {
  try {
    window.localStorage.setItem(chave, JSON.stringify(v));
  } catch {
    /* armazenamento indisponível: vale só nesta visita */
  }
}

export const lerPedidos = () =>
  ler<PedidoDoAparelho>(PEDIDOS, (p) => !!p && typeof (p as PedidoDoAparelho).chave === 'string' && typeof (p as PedidoDoAparelho).numero === 'number' && Array.isArray((p as PedidoDoAparelho).itens));

/** O mais novo primeiro; guarda os 30 últimos. */
export function guardarPedido(p: PedidoDoAparelho): PedidoDoAparelho[] {
  const lista = [p, ...lerPedidos().filter((x) => x.chave !== p.chave)].slice(0, 30);
  gravar(PEDIDOS, lista);
  return lista;
}

export function atualizarEtapas(etapas: Record<string, string>): PedidoDoAparelho[] {
  const lista = lerPedidos().map((p) => ({ ...p, etapa: etapas[p.chave] ?? p.etapa }));
  gravar(PEDIDOS, lista);
  return lista;
}

export const lerFavoritos = () => ler<string>(FAVORITOS, (x) => typeof x === 'string');
export function alternarFavorito(id: string): string[] {
  const atual = lerFavoritos();
  const lista = atual.includes(id) ? atual.filter((x) => x !== id) : [id, ...atual].slice(0, 50);
  gravar(FAVORITOS, lista);
  return lista;
}

/** Nome da etapa para o cliente. */
export const textoDaEtapa = (etapa: string, modo: 'delivery' | 'retirada') =>
  ({
    aguardando: 'Esperando o restaurante confirmar',
    preparo: 'Em preparo',
    pronto: modo === 'delivery' ? 'Pronto, esperando o entregador' : 'Pronto para retirar',
    entrega: 'Saiu para entrega',
    concluido: modo === 'delivery' ? 'Entregue' : 'Retirado',
    recusado: 'Não foi aceito pelo restaurante',
    cancelado: 'Cancelado',
  })[etapa] ?? 'Enviado';

/**
 * FID-003: nome (desde a entrada) e telefone (desde o primeiro pedido) guardados neste celular,
 * para não perguntar de novo. Só o próprio celular lê; o servidor não mostra nada pelo telefone.
 */
export function lerCliente(): { nome: string; telefone: string } {
  try {
    const v = JSON.parse(window.localStorage.getItem(CLIENTE) ?? '{}') as { nome?: unknown; telefone?: unknown };
    return { nome: typeof v.nome === 'string' ? v.nome : '', telefone: typeof v.telefone === 'string' ? v.telefone : '' };
  } catch {
    return { nome: '', telefone: '' };
  }
}
export const guardarCliente = (c: { nome: string; telefone: string }) => gravar(CLIENTE, c);
