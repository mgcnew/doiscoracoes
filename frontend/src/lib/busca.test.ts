import { describe, expect, it } from 'vitest';
import { combina, lerBusca } from './busca';

describe('busca sem acento, maiúsculas e pontuação', () => {
  it('acha o produto do jeito que a pessoa digitar', () => {
    expect(combina('Coca-Cola 2 L', 'coca 2l')).toBe(true);
    expect(combina('Coca-Cola 2 L', 'COCACOLA')).toBe(true);
    expect(combina('Guaraná 2 L', 'guarana')).toBe(true);
    expect(combina('Água sem gás', 'agua s/ gas')).toBe(true);
    expect(combina('Água sem gás', 'agua gas')).toBe(true);
    expect(combina('Frango c/ catupiry', 'frango c catupiry')).toBe(true);
    expect(combina('Marguerita', 'calabresa')).toBe(false);
    expect(combina('Qualquer', '  ')).toBe(true);
  });
});

describe('lerBusca', () => {
  it('"3*coca" pede 3 unidades e busca coca; sem asterisco é 1', () => {
    expect(lerBusca('3*coca')).toEqual({ qtd: 3, termo: 'coca' });
    expect(lerBusca(' 12 * guaraná 2l')).toEqual({ qtd: 12, termo: 'guaraná 2l' });
    expect(lerBusca('0*coca').qtd).toBe(1);
    expect(lerBusca('coca 2l')).toEqual({ qtd: 1, termo: 'coca 2l' });
  });
});
