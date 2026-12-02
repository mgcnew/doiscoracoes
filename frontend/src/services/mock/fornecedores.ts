import type { FornecedoresService } from '../contracts/fornecedores';
import type { Supplier } from '@/domain/fornecedores';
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
    const forma = c.origem === 'caixa' ? 'Dinheiro do caixa' : (mockFinanceiro.snapshot().origens.find((o) => o.value === c.origem)?.label ?? 'Conta');
    if (c.origem === 'caixa') {
      await mockCaixa.registrar({ hora: '20h41', kind: 'despesa', desc: `${c.descricao}, ${nome}`, valor: -c.valor });
    } else {
      await mockFinanceiro.registrarDespesa({ descricao: `${nome}: ${c.descricao}`, valor: c.valor, data: '28/11/2026', categoria: c.categoria, tipo: 'Variável', paga: true, origem: c.origem });
    }
    const compra = { data: '28/11', titulo: c.descricao, sub: `Registrado por ${c.por} agora`, forma, valor: c.valor };
    store.set((list) => list.map((s) => (s.id === c.fornecedorId ? { ...s, hist: [compra, ...s.hist] } : s)));
  },
  async cadastrar(f) {
    const id = `forn-${Date.now()}`;
    store.set((list) => [...list, { id, nome: f.nome, tipo: f.observacoes ?? '', aberto: '', dados: [f.documento && `CPF/CNPJ ${f.documento}`, f.contato].filter(Boolean).join('. ') || 'Sem dados cadastrados.', cards: [['Comprado no mês', 'R$ 0,00'], ['Em aberto', 'R$ 0,00'], ['Última compra', '—']], hist: [] }]);
  },
  async resolverPendencia() {
    throw new Error('Na demonstração não há pendências com fornecedores.');
  },
};
