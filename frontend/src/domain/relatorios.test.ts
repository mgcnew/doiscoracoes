import { describe, expect, it } from 'vitest';
import { toCsv, totalAlmoco, variacao } from './relatorios';
import { REPORTS } from '@/mocks/relatorios';

describe('relatórios', () => {
  it('variação da semana', () => {
    expect(variacao(29544.9, 27902.4)).toBe(5.9);
  });
  it('linhas somam o faturamento do período', () => {
    const p = REPORTS.semana;
    expect(p.rows.reduce((t, r) => t + r[3], 0)).toBeCloseTo(p.fat, 2);
    expect(totalAlmoco(p)).toBeCloseTo(13902.6, 2);
  });
  it('gera CSV com total', () => {
    const csv = toCsv(REPORTS.semana);
    expect(csv.split('\r\n')).toHaveLength(9);
    expect(csv).toContain('Total;538;13902,60;15642,30;29544,90');
  });
});
