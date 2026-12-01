import type { FornecedoresService } from '../contracts/fornecedores';
import { FORMA_COMPRA_LABEL, type Supplier } from '@/domain/fornecedores';
import { SUPPLIERS } from '@/mocks/fornecedores';
import { createStore } from './store';
import { mockCaixa } from './caixa';
import { mockFinanceiro } from './financeiro';

const store = createStore<Supplier[]>(structuredClone(SUPPLIERS));

export const mockFornecedores: FornecedoresService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async registrarCompraNaHora(c) {
    const nome = store.get().find((s) => s.id === c.fornecedorId)?.nome ?? '';
    if (c.forma === 'caixa') {
      await mockCaixa.registrar({ hora: '20h41', kind: 'despesa', desc: `${c.descricao}, ${nome}`, valor: -c.valor });
    } else {
      await mockFinanceiro.registrarDespesa({ descricao: `${nome}: ${c.descricao}`, valor: c.valor, data: '28/11/2026', categoria: 'Alimentos', tipo: 'Variável', paga: true });
    }
    const compra = { data: '28/11', titulo: c.descricao, sub: `Registrado por ${c.por} agora`, forma: FORMA_COMPRA_LABEL[c.forma], valor: c.valor };
    store.set((list) => list.map((s) => (s.id === c.fornecedorId ? { ...s, hist: [compra, ...s.hist] } : s)));
  },
};
