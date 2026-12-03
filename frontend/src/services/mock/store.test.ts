import { describe, expect, it, vi } from 'vitest';
import { createStore } from './store';

describe('primeira carga do serviço (esqueleto)', () => {
  it('com o servidor começa carregando; o primeiro dado ou a falha encerram', () => {
    const s = createStore<number[]>([], { carregado: false });
    const ouvinte = vi.fn();
    s.subscribe(ouvinte);
    expect(s.carregado()).toBe(false);
    s.set(() => [1]);
    expect(s.carregado()).toBe(true);
    const falhou = createStore<number[]>([], { carregado: false });
    falhou.subscribe(ouvinte);
    falhou.marcarCarregado();
    expect(falhou.carregado()).toBe(true);
    expect(ouvinte).toHaveBeenCalledTimes(2);
  });

  it('o simulado já nasce carregado', () => {
    expect(createStore(0).carregado()).toBe(true);
  });
});
