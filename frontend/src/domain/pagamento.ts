import { brlCentavos } from '@/lib/format';

/** Recebimento de pagamento de um pedido: regras puras, em centavos para evitar erro de arredondamento. */

export type PayMethod = 'dinheiro' | 'pix' | 'credito' | 'debito' | 'vale';

export interface ParteEntrega {
  chave: string;
  meio: PayMethod;
  valor: number;
  destinoPix?: 'maquininha' | 'entregador';
  bandeira?: string;
}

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

/** C-Q12: percentual sobre os produtos líquidos, em centavos, meio centavo para cima. */
export const taxaDeServico = (produtosCentavos: number, percentual: number) =>
  produtosCentavos > 0 && percentual > 0 ? Math.floor((produtosCentavos * Math.round(percentual * 100) + 5_000) / 10_000) : 0;

type Saldos = { produtos: number; entrega: number; servico: number };

/**
 * FIN-064: reparte o valor na proporção dos saldos pendentes, com os centavos que sobram nos
 * maiores restos. O backend faz o mesmo cálculo (`backend/src/pagamentos/alocacao.ts`).
 */
export function alocarProporcional(valor: number, saldos: Saldos): Saldos {
  const chaves = ['produtos', 'entrega', 'servico'] as const;
  const r: Saldos = { produtos: 0, entrega: 0, servico: 0 };
  const total = chaves.reduce((t, k) => t + Math.max(0, saldos[k]), 0);
  if (valor <= 0 || total <= 0) return r;
  if (valor >= total) {
    for (const k of chaves) r[k] = Math.max(0, saldos[k]);
    return r;
  }
  const partes = chaves.map((k) => {
    const exato = (valor * Math.max(0, saldos[k])) / total;
    return { k, base: Math.floor(exato), resto: exato - Math.floor(exato) };
  });
  let sobra = valor - partes.reduce((t, p) => t + p.base, 0);
  for (const p of [...partes].sort((a, b) => b.resto - a.resto)) {
    if (sobra === 0) break;
    p.base += 1;
    sobra -= 1;
  }
  for (const p of partes) r[p.k] = p.base;
  return r;
}

/** PRC-005: o desconto da conta como foi dado, "R$ 10,00" ou "10%" (valor em centavos ou centésimos de ponto). */
export function textoDoDesconto(d: { tipo: 'valor' | 'percentual'; valor: number }): string {
  return d.tipo === 'valor' ? brlCentavos(d.valor) : `${String(d.valor / 100).replace('.', ',')}%`;
}
