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
  // Demonstração: bebidas do cardápio de exemplo que ainda não estão no estoque.
  async produtosSemControle() {
    const tem = new Set(store.get().map((i) => i.nome.toLowerCase()));
    return [
      { id: 'agua', nome: 'Água sem gás', categoria: 'Bebidas' },
      { id: 'suco', nome: 'Suco de laranja', categoria: 'Bebidas' },
      { id: 'cerveja', nome: 'Cerveja 600 ml', categoria: 'Bebidas' },
    ].filter((p) => !tem.has(p.nome.toLowerCase()));
  },
  async controlarNoEstoque(produtoIds) {
    const nomes: Record<string, string> = { agua: 'Água sem gás', suco: 'Suco de laranja', cerveja: 'Cerveja 600 ml' };
    for (const id of produtoIds) await this.criarItem({ nome: nomes[id] ?? id, cat: 'Bebida', u: 'un', min: 0 });
    return produtoIds.length;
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
