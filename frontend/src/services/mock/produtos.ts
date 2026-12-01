import type { ProdutosService, ProdutosState } from '../contracts/produtos';
import { ADMIN_PRODUCTS, PROD_CATS, TURNO_LABEL } from '@/mocks/produtos';
import { createStore } from './store';

const store = createStore<ProdutosState>({ produtos: structuredClone(ADMIN_PRODUCTS), categorias: PROD_CATS, turnos: TURNO_LABEL });

export const mockProdutos: ProdutosService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async definirDisponivel(id, disponivel) {
    store.set((s) => ({ ...s, produtos: s.produtos.map((p) => (p.id === id ? { ...p, on: disponivel } : p)) }));
  },
  async salvar(produto) {
    store.set((s) => ({ ...s, produtos: s.produtos.map((p) => (p.id === produto.id ? produto : p)) }));
  },
};
