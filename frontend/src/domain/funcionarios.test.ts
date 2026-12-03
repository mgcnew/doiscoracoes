import { describe, expect, it } from 'vitest';
import { brParaIso, cpfValido, descreverPagamento, isoParaBr, mascararCpf } from './funcionarios';

describe('funcionários (FUN-001 a FUN-003)', () => {
  it('descreve o pagamento de cada periodicidade', () => {
    expect(descreverPagamento({ valor: 1600, periodicidade: 'mensal', dias: [10] })).toMatch(/1\.600,00 por mês, todo dia 10$/);
    expect(descreverPagamento({ valor: 800, periodicidade: 'quinzenal', dias: [20, 5] })).toMatch(/por quinzena, dias 5 e 20$/);
    expect(descreverPagamento({ valor: 300, periodicidade: 'semanal', dias: [5] })).toMatch(/por semana, toda sexta$/);
  });

  it('confere e mascara o CPF', () => {
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(cpfValido('529.982.247-26')).toBe(false);
    expect(cpfValido('111.111.111-11')).toBe(false);
    expect(mascararCpf('52998224725')).toBe('529.982.247-25');
    expect(mascararCpf('5299')).toBe('529.9');
  });

  it('converte datas entre a tela e a API', () => {
    expect(brParaIso('03/12/2026')).toBe('2026-12-03');
    expect(isoParaBr('2026-12-03')).toBe('03/12/2026');
    expect(brParaIso('')).toBeNull();
  });
});
