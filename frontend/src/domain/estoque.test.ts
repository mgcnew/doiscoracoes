import { describe, expect, it } from 'vitest';
import { STOCK_FILTERS, abaixoDoMinimo, ajuste, fmtQtd } from './estoque';
import { STOCK } from '@/mocks/estoque';

describe('estoque', () => {
  it('formata unidades e quilos', () => {
    expect(fmtQtd(3.2, 'kg')).toBe('3,200 kg');
    expect(fmtQtd(6, 'un')).toBe('6 un');
  });
  it('itens abaixo do mínimo do design', () => {
    expect(STOCK.filter(abaixoDoMinimo).map((i) => i.id)).toEqual(['coca', 'muss', 'lata']);
    expect(STOCK.filter(STOCK_FILTERS.ingr)).toHaveLength(4);
  });
  it('ajuste de contagem', () => {
    expect(ajuste(4.35, 3.2)).toBe(1.15);
    expect(ajuste(6, 6)).toBe(0);
  });
});
