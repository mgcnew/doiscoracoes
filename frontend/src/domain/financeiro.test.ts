import { describe, expect, it } from 'vitest';
import { billStatus, gruposCelular, matchesBill, pendentes, possivelDuplicada, proximos7, soma, vencidas } from './financeiro';
import { BILLS } from '@/mocks/financeiro';

describe('contas a pagar', () => {
  it('totais do design', () => {
    expect(soma(vencidas(BILLS))).toBe(640);
    expect(soma(proximos7(BILLS))).toBe(10678.45);
    expect(soma(pendentes(BILLS))).toBe(16890.63);
  });
  it('situação por vencimento', () => {
    expect(billStatus(BILLS[0]!).label).toBe('Vencida');
    expect(billStatus(BILLS[1]!).label).toBe('Vence em 2 dias');
    expect(billStatus({ ...BILLS[1]!, pagaEm: '28/11' }).label).toBe('Paga');
  });
  it('filtro "até 7 dias" inclui vencidas, como no design', () => {
    expect(BILLS.filter((b) => matchesBill(b, 'sete'))).toHaveLength(7);
  });
  it('grupos do celular', () => {
    const g = gruposCelular(BILLS.filter((b) => b.d <= 7));
    expect(g.map((x) => x.rows.length)).toEqual([1, 3, 3]);
  });
  it('detecta conta possivelmente duplicada', () => {
    expect(possivelDuplicada(BILLS, 'Escritório de contabilidade', 650, '05/12/2026')?.id).toBe('7');
    expect(possivelDuplicada(BILLS, 'Escritório de contabilidade', 600, '05/12/2026')).toBeUndefined();
  });
});
