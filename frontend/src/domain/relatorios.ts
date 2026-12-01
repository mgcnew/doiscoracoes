import type { ReportPeriod } from '@/mocks/relatorios';

/** Variação percentual com 1 casa (ex.: 5,9). */
export const variacao = (atual: number, anterior: number) => (anterior > 0 ? Math.round((atual / anterior - 1) * 1000) / 10 : 0);

export const totalAlmoco = (p: ReportPeriod) => p.rows.reduce((t, r) => t + r[2], 0);

/** Planilha CSV (separador ";" para abrir direto no Excel em pt-BR). */
export function toCsv(p: ReportPeriod): string {
  const n = (v: number) => v.toFixed(2).replace('.', ',');
  const lines = [[p.colLabel, 'Pedidos', 'Almoço', 'Noite', 'Faturamento'].join(';')];
  for (const [label, ped, alm, tot] of p.rows) lines.push([label, ped, n(alm), n(tot - alm), n(tot)].join(';'));
  const alm = totalAlmoco(p);
  lines.push(['Total', p.pedidos, n(alm), n(p.fat - alm), n(p.fat)].join(';'));
  return '﻿' + lines.join('\r\n');
}
