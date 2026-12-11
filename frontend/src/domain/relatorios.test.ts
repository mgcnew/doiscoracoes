import { describe, expect, it } from 'vitest';
import { periodoDoAtalho, periodoEscolhido, toCsv, totalAlmoco, variacao } from './relatorios';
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

describe('período dos relatórios (REL-007)', () => {
  it('atalhos a partir de hoje: semana começa na segunda, mês passado vira o ano', () => {
    // Sexta, 11/12/2026.
    expect(periodoDoAtalho('hoje', '2026-12-11')).toMatchObject({ de: '2026-12-11', ate: '2026-12-11' });
    expect(periodoDoAtalho('ontem', '2026-12-11')).toMatchObject({ de: '2026-12-10', ate: '2026-12-10' });
    expect(periodoDoAtalho('semana', '2026-12-11')).toMatchObject({ de: '2026-12-07', ate: '2026-12-11' });
    expect(periodoDoAtalho('mes', '2026-12-11')).toMatchObject({ de: '2026-12-01', ate: '2026-12-11' });
    expect(periodoDoAtalho('mesPassado', '2026-12-11')).toMatchObject({ de: '2026-11-01', ate: '2026-11-30' });
    expect(periodoDoAtalho('mesPassado', '2027-01-05')).toMatchObject({ de: '2026-12-01', ate: '2026-12-31' });
    expect(periodoEscolhido('2026-12-01', '2026-12-08').rotulo).toBe('01/12 a 08/12');
  });
});
