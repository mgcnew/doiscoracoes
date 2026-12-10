import { homePathOf, tem, type StaffUser } from './user';
import type { Mesa, Order } from './pedidos';

/**
 * AVI-001 (decisões do proprietário de 08/12/2026): avisos à equipe, na tela e com som.
 * - Pedido novo do cardápio digital: quem confirma pedidos (caixa e atendimento, não o garçom de
 *   salão nem o entregador); fixo, com o som repetindo até "Vi".
 * - Pedido pronto: na mesa, o garçom que lançou; no balcão, na retirada e no delivery, o caixa.
 *   Toca uma vez e some em 15 segundos.
 * - Mesa pediu a conta: o caixa; fixo, com o som repetindo até "Vi".
 */
export type TipoAviso = 'pedido_novo' | 'pronto' | 'conta' | 'lancado';

export interface AvisoEquipe {
  /** Estável: o mesmo aviso tem o mesmo id em todas as leituras (o "Vi" se guarda por ele). */
  id: string;
  tipo: TipoAviso;
  titulo: string;
  detalhe: string;
  /** Para onde o toque leva. */
  para: string;
  /** Fixo: fica na tela e repete o som até "Vi". */
  fixo: boolean;
}

/** Garçom de salão: atendente com as Mesas como tela inicial (C-06). */
export const ehGarcom = (u: StaffUser) => u.profile === 'atendente' && homePathOf(u) === '/mesas';

/** Quem confirma pedidos: cria pedidos e não é garçom de salão nem entregador. */
export const recebePedidoNovo = (u: StaffUser) => tem(u, 'ped_criar') && u.profile !== 'entregador' && !ehGarcom(u);

/** O caixa: quem abre e movimenta o próprio turno. */
export const ehCaixa = (u: StaffUser) => tem(u, 'cx_proprio');

export const recebeConta = ehCaixa;

/** Pronto: mesa avisa quem lançou (pedido do QR, sem quem lançou: os garçons); o resto, o caixa. */
export function recebePronto(u: StaffUser, o: Order): boolean {
  if (o.tipo === 'mesa') return o.criadoPorId ? o.criadoPorId === u.id : ehGarcom(u);
  return ehCaixa(u);
}

/** Pedidos do cardápio digital esperando a equipe confirmar. */
export function pedidosNovos(orders: Order[]): AvisoEquipe[] {
  return orders
    .filter((o) => o.stage === 'aguardando' && o.origem !== 'mesa')
    .map((o) => ({
      id: `novo-${o.id}`,
      tipo: 'pedido_novo' as const,
      titulo: `Pedido novo #${o.id} pelo cardápio digital`,
      detalhe: `${o.onde}${o.cliente ? `, ${o.cliente}` : ''}. Confirme ou recuse no quadro.`,
      para: `/pedidos?pedido=${o.id}`,
      fixo: true,
    }));
}

/**
 * Pedidos que ficaram prontos desde a leitura anterior, para quem deve ser avisado. Na primeira
 * leitura (`antes` nulo) nada toca: só o que mudar com a tela aberta.
 */
export function prontosNovos(antes: Map<number, Order['stage']> | null, depois: Order[], u: StaffUser): AvisoEquipe[] {
  if (!antes) return [];
  return depois
    .filter((o) => o.stage === 'pronto' && antes.has(o.id) && antes.get(o.id) !== 'pronto' && recebePronto(u, o))
    .map((o) => ({
      id: `pronto-${o.id}-${Date.now()}`,
      tipo: 'pronto' as const,
      titulo: o.tipo === 'mesa' ? `${o.onde}: pedido #${o.id} pronto para servir` : `Pedido #${o.id} pronto: ${o.onde}`,
      detalhe: o.itens.map((i) => `${i.q}x ${i.nome}`).join(', '),
      para: o.tipo === 'mesa' && o.mesa != null ? `/mesas/${o.mesa}` : `/pedidos?pedido=${o.id}`,
      fixo: false,
    }));
}

/**
 * AVI-004: pedido de mesa lançado por outra pessoa da equipe (o garçom), para o caixa. Um toque e
 * some sozinho, como o "pronto". Na primeira leitura (`antes` nulo) nada toca.
 */
export function lancadosNovos(antes: Map<number, Order['stage']> | null, depois: Order[], u: StaffUser): AvisoEquipe[] {
  if (!antes || !ehCaixa(u)) return [];
  return depois
    .filter((o) => !antes.has(o.id) && o.tipo === 'mesa' && o.stage !== 'aguardando' && !!o.criadoPorId && o.criadoPorId !== u.id)
    .map((o) => ({
      id: `lancado-${o.id}`,
      tipo: 'lancado' as const,
      titulo: `${o.onde}: pedido #${o.id} lançado${o.quem ? ` por ${o.quem.replace(/^(Garçom|Recebido por)\s+/i, '')}` : ''}`,
      detalhe: o.itens.map((i) => `${i.q}x ${i.nome}`).join(', '),
      para: o.mesa != null ? `/mesas/${o.mesa}` : `/pedidos?pedido=${o.id}`,
      fixo: false,
    }));
}

/**
 * Mesas que pediram a conta. Pedida pelo QR, o aviso do QR (MES-001) já mostra: não repete aqui.
 * O id leva o total, para a mesa que pedir de novo depois de consumir mais avisar outra vez.
 */
export function contasPedidas(mesas: Mesa[], comChamadoDoQr: number[]): AvisoEquipe[] {
  return mesas
    .filter((m) => m.estado === 'conta' && !comChamadoDoQr.includes(m.n))
    .map((m) => ({
      id: `conta-${m.n}-${Math.round((m.totalComServico ?? m.total ?? 0) * 100)}`,
      tipo: 'conta' as const,
      titulo: `Mesa ${m.n} pediu a conta`,
      detalhe: `Total com serviço: ${(m.totalComServico ?? m.total ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}. A pré-conta saiu na impressora.`,
      para: m.pedidoId ? `/pedidos/${m.pedidoId}/pagamento` : `/mesas/${m.n}`,
      fixo: true,
    }));
}

/** Contagem no título da aba: "(2) Pedidos · Dois Corações". */
export const tituloComContagem = (titulo: string, n: number) => {
  const sem = titulo.replace(/^\(\d+\)\s/, '');
  return n > 0 ? `(${n}) ${sem}` : sem;
};
