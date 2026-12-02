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
  origens: [...BANKS.map((b) => ({ value: b.id, label: b.nome })), { value: 'caixa', label: 'Dinheiro do caixa' }],
});
let nextId = 100;
const nomeDa = (origem: string) => store.get().origens.find((o) => o.value === origem)?.label ?? origem;

export const mockFinanceiro: FinanceiroService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async marcarPaga(id, origem, data, valor) {
    store.set((s) => ({ ...s, pagoNoMes: s.pagoNoMes + valor, bills: s.bills.map((b) => (b.id === id ? { ...b, pagaEm: data.slice(0, 5), conta: nomeDa(origem), valor } : b)) }));
  },
  async desmarcarPaga(id) {
    store.set((s) => ({
      ...s,
      pagoNoMes: s.pagoNoMes - (s.bills.find((b) => b.id === id && b.pagaEm)?.valor ?? 0),
      bills: s.bills.map((b) => (b.id === id ? { ...b, pagaEm: undefined, conta: undefined } : b)),
    }));
  },
  async novaConta(c) {
    // No protótipo, a distância em dias até o vencimento é aproximada pela data dd/mm de 2026.
    const [dd, mm] = c.vencimento.split('/').map(Number);
    const d = dd && mm ? Math.round((Date.UTC(2026, mm - 1, dd) - Date.UTC(2026, 10, 28)) / 86400000) : 30;
    const parcelas = Math.max(1, c.parcelas);
    const novas = Array.from({ length: parcelas }, (_, i) => ({
      id: String(nextId++),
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
  async criarConta(c) {
    const id = `conta-${nextId++}`;
    store.set((s) => ({
      ...s,
      banks: [...s.banks, { id, nome: c.nome, saldo: c.saldoInicial, informadoEm: c.desde.slice(0, 5), diasDesde: 0 }],
      origens: [...s.origens.slice(0, -1), { value: id, label: c.nome }, ...s.origens.slice(-1)],
    }));
  },
  async transferir(de, para, valor, descricao) {
    const mov = { tipo: 'Transferência entre contas', desc: `28/11, da ${nomeDa(de).toLowerCase()} para a ${nomeDa(para).toLowerCase()}${descricao ? `, ${descricao}` : ''}`, valor };
    store.set((s) => ({ ...s, movimentosBanco: [mov, ...s.movimentosBanco] }));
  },
  async receber() {
    throw new Error('Na demonstração, os recebíveis não são baixados.');
  },
};
