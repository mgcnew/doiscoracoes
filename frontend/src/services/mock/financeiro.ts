import type { FinanceiroService, FinanceiroState } from '../contracts/financeiro';
import { BANKS, BILLS, CATEGORIAS_FIN, DESPESAS_MES, FORNECEDORES_CONTA, MOVIMENTOS_BANCO, PAGO_NOVEMBRO, RECEBER } from '@/mocks/financeiro';
import { createStore } from './store';

const store = createStore<FinanceiroState>({
  bills: structuredClone(BILLS),
  banks: structuredClone(BANKS),
  despesasRegistradas: [],
  pagoNoMes: PAGO_NOVEMBRO,
  receber: RECEBER,
  despesasMes: DESPESAS_MES,
  movimentosBanco: MOVIMENTOS_BANCO,
  categorias: CATEGORIAS_FIN,
  fornecedoresConta: FORNECEDORES_CONTA,
});
let nextId = 100;

export const mockFinanceiro: FinanceiroService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async marcarPaga(id, conta, data, valor) {
    store.set((s) => ({ ...s, bills: s.bills.map((b) => (b.id === id ? { ...b, pagaEm: data, conta, valor } : b)) }));
  },
  async desmarcarPaga(id) {
    store.set((s) => ({ ...s, bills: s.bills.map((b) => (b.id === id ? { ...b, pagaEm: undefined, conta: undefined } : b)) }));
  },
  async novaConta(c) {
    // No protótipo, a distância em dias até o vencimento é aproximada pela data dd/mm de 2026.
    const [dd, mm] = c.vencimento.split('/').map(Number);
    const d = dd && mm ? Math.round((Date.UTC(2026, mm - 1, dd) - Date.UTC(2026, 10, 28)) / 86400000) : 30;
    const parcelas = Math.max(1, c.parcelas);
    const novas = Array.from({ length: parcelas }, (_, i) => ({
      id: nextId++,
      data: c.vencimento.slice(0, 5),
      dia: '',
      d: d + i * 30,
      fornecedor: c.fornecedor,
      descricao: parcelas > 1 ? `Parcela ${i + 1} de ${parcelas}` : c.repetirMensal ? 'Mensal' : 'Conta avulsa',
      categoria: c.categoria,
      valor: Math.round((c.valor / parcelas) * 100) / 100,
      boleto: !!c.linhaDigitavel,
      linhaDigitavel: c.linhaDigitavel,
    }));
    store.set((s) => ({ ...s, bills: [...s.bills, ...novas].sort((a, b) => a.d - b.d) }));
  },
  async registrarDespesa(d) {
    store.set((s) => ({ ...s, despesasRegistradas: [{ ...d }, ...s.despesasRegistradas] }));
    if (!d.paga) await mockFinanceiro.novaConta({ fornecedor: d.descricao, valor: d.valor, vencimento: d.data, parcelas: 1, repetirMensal: false, categoria: d.categoria });
  },
  async informarSaldo(bankId, valor, por) {
    store.set((s) => ({ ...s, banks: s.banks.map((b) => (b.id === bankId ? { ...b, saldo: valor, informadoPor: por, informadoEm: '28/11', diasDesde: 0 } : b)) }));
  },
};
