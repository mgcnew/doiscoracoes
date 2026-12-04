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
  async criarItem(i) {
    const item = { id: `item-${Date.now()}`, nome: i.nome, cat: i.cat, u: i.u, q: 0, min: i.min, contagem: 'Nunca contado', contadoCurto: 'nunca', autoBaixa: false, noCardapio: null, movs: [] };
    store.set((list) => [...list, item]);
    return item;
  },
  async definirValidade(id, validade) {
    store.set((l) => l.map((i) => (i.id === id ? { ...i, validade, validadeSituacao: validade ? 'ok' : null } : i)));
  },
  async registrarPerda(id, quantidade, motivo) {
    store.set((list) => list.map((i) => (i.id === id ? { ...i, q: ajuste(i.q - quantidade, 0), movs: [{ tipo: 'Perda', onde: `Agora, ${motivo}`, valor: -quantidade }, ...i.movs] } : i)));
  },
  async definirDisponivel(id, disponivel) {
    store.set((list) => list.map((i) => (i.id === id && i.noCardapio !== null ? { ...i, noCardapio: disponivel } : i)));
  },
};
