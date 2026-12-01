/** Recebimento de pagamento de um pedido: regras puras, em centavos para evitar erro de arredondamento. */

export type PayMethod = 'dinheiro' | 'pix' | 'credito' | 'debito' | 'vale';

export const PAY_LABEL: Record<PayMethod, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  credito: 'Cartão de crédito',
  debito: 'Cartão de débito',
  vale: 'Vale-refeição',
};

export interface Payment {
  metodo: PayMethod;
  valor: number;
  troco?: number;
}

const cents = (v: number) => Math.round(v * 100);

export const totalPago = (pays: Payment[]) => pays.reduce((t, p) => t + cents(p.valor), 0) / 100;

/** Quanto falta receber (nunca negativo). */
export const faltaReceber = (total: number, pays: Payment[]) => Math.max(0, cents(total) - cents(totalPago(pays))) / 100;

/** Troco = entregue − valor nesta forma, só em dinheiro. */
export const troco = (metodo: PayMethod, valor: number, entregue: number) =>
  metodo === 'dinheiro' ? Math.max(0, cents(entregue) - cents(valor)) / 100 : 0;

export type AddCheck = { ok: true } | { ok: false; reason: 'valor_invalido' | 'maior_que_falta' | 'quitado' | 'entregue_insuficiente' };

export function podeRegistrar(total: number, pays: Payment[], metodo: PayMethod, valor: number, entregue: number): AddCheck {
  const falta = faltaReceber(total, pays);
  if (falta <= 0) return { ok: false, reason: 'quitado' };
  if (!(valor > 0)) return { ok: false, reason: 'valor_invalido' };
  if (cents(valor) > cents(falta)) return { ok: false, reason: 'maior_que_falta' };
  if (metodo === 'dinheiro' && cents(entregue) < cents(valor)) return { ok: false, reason: 'entregue_insuficiente' };
  return { ok: true };
}

/** Divide em partes iguais; a última parte ajusta os centavos. */
export function dividir(total: number, partes: number): number[] {
  if (partes <= 1) return [total];
  const base = Math.floor(cents(total) / partes);
  const parts = Array.from({ length: partes }, () => base);
  parts[partes - 1] = cents(total) - base * (partes - 1);
  return parts.map((c) => c / 100);
}
