/**
 * C-Q08: parcelas iguais, a última ajusta os centavos; vencimento no mesmo dia de cada mês, ou no
 * último dia quando o mês não tem esse dia. Sem ajuste para dia útil. Datas em "AAAA-MM-DD".
 */
export function dividirParcelas(total: number, parcelas: number, primeiroVencimento: string): Array<{ valor: number; vencimento: string }> {
  const n = Math.max(1, Math.floor(parcelas));
  const base = Math.floor(total / n);
  const [ano, mes, dia] = primeiroVencimento.split('-').map(Number) as [number, number, number];
  return Array.from({ length: n }, (_, i) => ({
    valor: i === n - 1 ? total - base * (n - 1) : base,
    vencimento: mesSeguinte(ano, mes, dia, i),
  }));
}

/** O mesmo dia, `meses` depois; no último dia do mês quando o dia não existe. */
export function mesSeguinte(ano: number, mes: number, dia: number, meses: number): string {
  const total = mes - 1 + meses;
  const a = ano + Math.floor(total / 12);
  const m = (((total % 12) + 12) % 12) + 1;
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${a}-${String(m).padStart(2, '0')}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`;
}
