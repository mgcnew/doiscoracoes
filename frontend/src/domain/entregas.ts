/** Entregas e acerto com motoboys: regras puras. */

export const TAXA_ENTREGA = 8;

export type DeliveryStatus = 'pronto' | 'rua' | 'entregue' | 'devolvido';
export type DeliveryPay = 'dinheiro' | 'cartao' | 'pix';

export interface Rider {
  id: string;
  nome: string;
  ini: string;
  /** Entregas já feitas e devolvidas antes destes pedidos. */
  antes: number;
  folga?: boolean;
}

export interface Delivery {
  id: number;
  status: DeliveryStatus;
  rider: string;
  cliente: string;
  endereco: string;
  produtos: number;
  forma: DeliveryPay;
  troco?: number;
  hora: string;
}

export const FORMA_LABEL: Record<DeliveryPay, string> = { dinheiro: 'Dinheiro', cartao: 'Cartão na maquininha', pix: 'Pix, já pago' };

export const totalEntrega = (d: Delivery) => d.produtos + TAXA_ENTREGA;

/** Dinheiro que o motoboy recebe do cliente e devolve inteiro ao caixa. */
export const dinheiroDoCliente = (d: Delivery) => (d.forma === 'dinheiro' ? totalEntrega(d) : 0);

export const entregasDoDia = (r: Rider, list: Delivery[]) => r.antes + list.filter((d) => d.rider === r.id && d.status !== 'pronto').length;
export const naRua = (riderId: string, list: Delivery[]) => list.filter((d) => d.rider === riderId && d.status === 'rua').length;

/** Dinheiro ainda com o motoboy (na rua ou entregue e não devolvido). */
export const dinheiroPendente = (riderId: string, list: Delivery[]) =>
  list.filter((d) => d.rider === riderId && (d.status === 'rua' || d.status === 'entregue')).reduce((t, d) => t + dinheiroDoCliente(d), 0);

export const taxasDoDia = (r: Rider, list: Delivery[]) => entregasDoDia(r, list) * TAXA_ENTREGA;

export type SettleState = 'acertado' | 'aguardando_devolucao' | 'entregas_abertas' | 'pronto';

/** O acerto só libera quando todo o dinheiro das entregas já voltou ao caixa. */
export function situacaoAcerto(r: Rider, list: Delivery[], acertado: boolean): SettleState {
  if (acertado) return 'acertado';
  if (dinheiroPendente(r.id, list) > 0) return 'aguardando_devolucao';
  if (list.some((d) => d.rider === r.id && (d.status === 'rua' || d.status === 'entregue'))) return 'entregas_abertas';
  return 'pronto';
}

/** Troco que o motoboy leva: valor da nota do cliente − total. */
export const trocoParaLevar = (d: Delivery) => (d.troco ? Math.max(0, d.troco - totalEntrega(d)) : 0);
