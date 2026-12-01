import { describe, expect, it } from 'vitest';
import { aplicarDesconto, saldoPendente, totalPorTipo } from './funcionarios';
import { EMPLOYEES } from '@/mocks/funcionarios';

describe('funcionários', () => {
  const paulo = EMPLOYEES[0]!;
  it('saldo do Paulo é R$ 86,00', () => {
    expect(saldoPendente(paulo.movs)).toBe(86);
    expect(totalPorTipo(paulo.movs, 'consumo')).toBe(61.9);
  });
  it('desconto limitado ao saldo', () => {
    expect(aplicarDesconto(86, 50)).toEqual({ desconto: 50, resto: 36 });
    expect(aplicarDesconto(86, 120)).toEqual({ desconto: 86, resto: 0 });
  });
});
