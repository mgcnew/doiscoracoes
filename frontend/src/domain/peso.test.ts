import { describe, expect, it } from 'vitest';
import { gramasDigitadas, pesoNoCampo, valorDoPeso } from './peso';

describe('peso com a vírgula automática', () => {
  it('os três últimos números são os gramas', () => {
    expect(gramasDigitadas('532')).toBe(532);
    expect(pesoNoCampo(532)).toBe('0,532');
    // Digitar mais um número no fim do que já está no campo.
    expect(gramasDigitadas('0,5321')).toBe(5321);
    // Apagar o último.
    expect(gramasDigitadas('0,53')).toBe(53);
    expect(pesoNoCampo(53)).toBe('0,053');
    expect(gramasDigitadas('')).toBe(0);
    expect(gramasDigitadas('99999')).toBe(20_000);
  });

  it('valor ao centavo mais próximo', () => {
    expect(valorDoPeso(69.9, 532)).toBe(37.19);
  });
});
