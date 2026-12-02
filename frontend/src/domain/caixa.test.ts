import { describe, expect, it } from 'vitest';
import { diferenca, esperadoNaGaveta, ficaNaGaveta, fundoDeAbertura, podeFechar } from './caixa';
import { CAIXA_MOVES } from '@/mocks/caixa';

describe('caixa do turno', () => {
  it('esperado na gaveta do design é R$ 378,40', () => {
    expect(esperadoNaGaveta(CAIXA_MOVES)).toBe(378.4);
  });
  it('contado R$ 371,50 dá R$ 6,90 a menos', () => {
    expect(diferenca(371.5, 378.4)).toBe(-6.9);
  });
  it('fundo variável e sangria opcional no fechamento (FIN-009, C-Q07)', () => {
    expect(fundoDeAbertura(CAIXA_MOVES)).toBe(200);
    expect(ficaNaGaveta(371.5, 171.5)).toBe(200);
    expect(ficaNaGaveta(371.5, 0)).toBe(371.5);
  });
  it('fechamento com diferença exige motivo e ciência', () => {
    expect(podeFechar(0, '', false, '')).toBe(true);
    expect(podeFechar(-6.9, '', false, '')).toBe(false);
    expect(podeFechar(-6.9, 'sei', true, '')).toBe(false);
    expect(podeFechar(-6.9, 'sei', true, 'troco a mais')).toBe(true);
    expect(podeFechar(-6.9, 'nao', true, '')).toBe(true);
    expect(podeFechar(-6.9, 'nao', false, '')).toBe(false);
  });
});
