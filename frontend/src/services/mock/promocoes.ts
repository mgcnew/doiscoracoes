import type { PromocoesService } from '../contracts/promocoes';
import type { Promo } from '@/domain/produtos';
import { PROMOS } from '@/mocks/produtos';
import { createStore } from './store';

const store = createStore<Promo[]>(structuredClone(PROMOS));
let nextId = 1;

export const mockPromocoes: PromocoesService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async definirAtiva(id, ativa) {
    store.set((list) => list.map((p) => (p.id === id && (p.st === 'ativa' || p.st === 'pausada') ? { ...p, st: ativa ? 'ativa' : 'pausada' } : p)));
  },
  async criar(input) {
    const promo: Promo = { ...input, id: `n${nextId++}` };
    store.set((list) => [promo, ...list]);
    return promo;
  },
};
