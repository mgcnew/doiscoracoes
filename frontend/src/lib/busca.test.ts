import { describe, expect, it } from 'vitest';
import { combina } from './busca';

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
