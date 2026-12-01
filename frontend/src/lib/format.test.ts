import { describe, expect, it } from 'vitest';
import { brl, brl0, brlK, parseBRL } from './format';

describe('format', () => {
  it('formata reais com centavos', () => {
    expect(brl(4862.5)).toBe('R$ 4.862,50');
    expect(brl(0)).toBe('R$ 0,00');
  });
  it('formata reais sem centavos e em milhares', () => {
    expect(brl0(1523.2)).toBe('R$ 1.523');
    expect(brlK(1523.2)).toBe('1,5 mil');
    expect(brlK(864.2)).toBe('864');
  });
  it('interpreta valores digitados', () => {
    expect(parseBRL('1.067,50')).toBe(1067.5);
    expect(parseBRL('R$ 80')).toBe(80);
    expect(parseBRL('')).toBeNull();
    expect(parseBRL('abc')).toBeNull();
  });
});
