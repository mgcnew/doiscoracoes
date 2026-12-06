/**
 * Regras puras da conta: taxa de serviço (C-Q12) e distribuição de um pagamento entre os
 * componentes (FIN-061, FIN-064). Tudo em centavos inteiros (invariante 13).
 */

export const COMPONENTES = ['produtos', 'entrega', 'servico', 'gorjeta'] as const;
export type Componente = (typeof COMPONENTES)[number];
export type Componentes = Record<Componente, number>;

/** Componentes que têm saldo devido; a gorjeta é só o que o cliente decide pagar a mais. */
export const COM_SALDO = ['produtos', 'entrega', 'servico'] as const;
export type ComponenteComSaldo = (typeof COM_SALDO)[number];

export const zerados = (): Componentes => ({ produtos: 0, entrega: 0, servico: 0, gorjeta: 0 });

export const somar = (c: Partial<Componentes>): number => COMPONENTES.reduce((t, k) => t + (c[k] ?? 0), 0);

/** C-Q12: percentual (centésimos de ponto: 1000 = 10%) sobre os produtos líquidos, meio centavo para cima. */
export function taxaDeServico(produtos: number, centesimos: number): number {
  if (produtos <= 0 || centesimos <= 0) return 0;
  return Math.floor((produtos * centesimos + 5_000) / 10_000);
}

/**
 * FIN-064: reparte `valor` na proporção dos saldos pendentes, com os centavos que sobram indo
 * para os maiores restos. A soma é sempre `valor`; nenhum componente passa do próprio saldo.
 * Quem chama garante `valor <= soma dos saldos`.
 */
export function alocarProporcional(valor: number, saldos: Record<ComponenteComSaldo, number>): Record<ComponenteComSaldo, number> {
  const pendentes = COM_SALDO.map((k) => ({ k, saldo: Math.max(0, saldos[k]) }));
  const total = pendentes.reduce((t, p) => t + p.saldo, 0);
  const r = { produtos: 0, entrega: 0, servico: 0 };
  if (valor <= 0 || total <= 0) return r;
  if (valor >= total) {
    for (const p of pendentes) r[p.k] = p.saldo;
    return r;
  }
  const partes = pendentes.map((p) => {
    const exato = (valor * p.saldo) / total;
    return { k: p.k, base: Math.floor(exato), resto: exato - Math.floor(exato) };
  });
  let sobra = valor - partes.reduce((t, p) => t + p.base, 0);
  // Empate no resto: a ordem dos componentes decide (produtos, entrega, serviço).
  for (const p of [...partes].sort((a, b) => b.resto - a.resto)) {
    if (sobra === 0) break;
    p.base += 1;
    sobra -= 1;
  }
  for (const p of partes) r[p.k] = p.base;
  return r;
}

export interface DescontoDaConta {
  tipo: 'valor' | 'percentual';
  /** Centavos, ou centésimos de ponto no percentual (1000 = 10%). */
  valor: number;
}

/** PRC-005: o desconto da conta em centavos, sobre os produtos; nunca passa deles. */
export function valorDoDesconto(produtos: number, d: DescontoDaConta | null): number {
  if (!d || produtos <= 0) return 0;
  const v = d.tipo === 'valor' ? d.valor : Math.floor((produtos * d.valor + 5_000) / 10_000);
  return Math.min(produtos, Math.max(0, v));
}

/**
 * PRC-005 (d): reparte `valor` na proporção dos `pesos`, com os centavos que sobram indo para os
 * maiores restos. A soma é sempre `valor` (quando há peso).
 */
export function repartir(valor: number, pesos: number[]): number[] {
  const total = pesos.reduce((t, p) => t + Math.max(0, p), 0);
  if (valor <= 0 || total <= 0) return pesos.map(() => 0);
  const partes = pesos.map((p, i) => {
    const exato = (valor * Math.max(0, p)) / total;
    return { i, base: Math.floor(exato), resto: exato - Math.floor(exato) };
  });
  let sobra = valor - partes.reduce((t, p) => t + p.base, 0);
  for (const p of [...partes].sort((a, b) => b.resto - a.resto || a.i - b.i)) {
    if (sobra === 0) break;
    p.base += 1;
    sobra -= 1;
  }
  return partes.map((p) => p.base);
}
