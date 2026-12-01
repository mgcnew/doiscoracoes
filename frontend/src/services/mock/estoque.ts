import type { EstoqueService } from '../contracts/estoque';
import { ajuste } from '@/domain/estoque';
import { STOCK } from '@/mocks/estoque';
import { createStore } from './store';

const store = createStore(structuredClone(STOCK));

export const mockEstoque: EstoqueService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async salvarContagem(id, contado, por) {
    store.set((list) =>
      list.map((i) =>
        i.id === id
          ? { ...i, q: contado, contagem: `Hoje 20h41, ${por}`, contadoCurto: 'agora', movs: [{ tipo: 'Contagem', onde: `Hoje 20h41, ${por}`, valor: ajuste(contado, i.q) }, ...i.movs] }
          : i,
      ),
    );
  },
  async definirDisponivel(id, disponivel) {
    store.set((list) => list.map((i) => (i.id === id && i.noCardapio !== null ? { ...i, noCardapio: disponivel } : i)));
  },
};
