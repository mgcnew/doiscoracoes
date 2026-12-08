import type { FinanceiroService, FinanceiroState, Maquininha, Repasses } from '../contracts/financeiro';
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

/** Demonstração da maquininha e dos repasses (dados inventados, coerentes com o design). */
const maquininha: Maquininha = {
  recebiveis: [
    { id: 'r1', meio: 'credito', origem: 'Mesa 7', valor: 161.15, esperado: 161.15, quando: '28/11 20h31', previsto: null, atrasado: false },
    { id: 'r2', meio: 'debito', origem: 'Pedido #1045', valor: 140, esperado: 140, quando: '28/11 20h44', previsto: null, atrasado: false },
    { id: 'r3', meio: 'vale', origem: 'Mesa 3', valor: 100, esperado: 100, quando: '27/11 13h10', previsto: null, atrasado: false },
  ],
  conciliacoes: [{ id: 'c1', creditado: 7388.4, taxa: 0, creditadoEm: '26/11', conta: 'Conta principal', referencia: 'Semana de 16 a 22/11', autor: 'Vanessa' }],
  taxas: {},
};
const repasses: Repasses = {
  servico: { recebido: 1486.5, repassado: 1200, disponivel: 286.5 },
  gorjeta: { recebido: 132, repassado: 100, disponivel: 32 },
  historico: [{ id: 'h1', categoria: 'servico', valor: 1200, pessoa: 'Paulo', quando: '25/11', origem: 'conta', autor: 'Valdeci' }],
  adiantamentos: [{ pessoaId: 'paulo', nome: 'Paulo', saldo: 150 }],
  pessoas: [
    { id: 'paulo', nome: 'Paulo' },
    { id: 'camila', nome: 'Camila' },
    { id: 'rafael', nome: 'Rafael' },
  ],
};
const nomeDa = (origem: string) => store.get().origens.find((o) => o.value === origem)?.label ?? origem;

export const mockFinanceiro: FinanceiroService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async marcarPaga(id, origem, data, valor) {
    store.set((s) => ({ ...s, pagoNoMes: s.pagoNoMes + valor, bills: s.bills.map((b) => (b.id === id ? { ...b, pagaEm: data.slice(0, 5), conta: nomeDa(origem), valor } : b)) }));
  },
  // Na demonstração não há contas de salário ligadas a funcionários.
  async situacaoSalario() {
    throw new Error('Pagar salário funciona com o sistema ligado ao servidor.');
  },
  async pagarSalario() {
    throw new Error('Pagar salário funciona com o sistema ligado ao servidor.');
  },
  async desfazerSalario() {},
  async desmarcarPaga(id) {
    store.set((s) => ({
      ...s,
      pagoNoMes: s.pagoNoMes - (s.bills.find((b) => b.id === id && b.pagaEm)?.valor ?? 0),
      bills: s.bills.map((b) => (b.id === id ? { ...b, pagaEm: undefined, conta: undefined } : b)),
    }));
  },
  async editarConta(id, c) {
    store.set((s) => ({
      ...s,
      bills: s.bills.map((b) =>
        b.id === id
          ? { ...b, fornecedor: c.fornecedor, descricao: c.descricao ?? '', descricaoLancada: c.descricao, categoria: c.categoria, valor: c.valor, vencimento: c.vencimento, data: c.vencimento.slice(0, 5), boleto: !!c.linhaDigitavel, linhaDigitavel: c.linhaDigitavel ?? undefined }
          : b,
      ),
    }));
  },
  async cancelarConta(id) {
    store.set((s) => ({ ...s, bills: s.bills.filter((b) => b.id !== id) }));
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
  async definirBanco(bankId, banco) {
    store.set((s) => ({ ...s, banks: s.banks.map((b) => (b.id === bankId ? { ...b, banco } : b)) }));
  },
  async criarConta(c) {
    const id = `conta-${nextId++}`;
    store.set((s) => ({
      ...s,
      banks: [...s.banks, { id, nome: c.nome, saldo: c.saldoInicial, informadoEm: c.desde.slice(0, 5), diasDesde: 0, banco: c.banco ?? null, tipo: c.tipo }],
      origens: [...s.origens.slice(0, -1), { value: id, label: c.nome }, ...s.origens.slice(-1)],
    }));
  },
  async transferir(de, para, valor, descricao) {
    const mov = { tipo: 'Transferência entre contas', desc: `28/11, da ${nomeDa(de).toLowerCase()} para a ${nomeDa(para).toLowerCase()}${descricao ? `, ${descricao}` : ''}`, valor };
    store.set((s) => ({ ...s, movimentosBanco: [mov, ...s.movimentosBanco] }));
  },
  async ajustarSaldo(bankId, valor, motivo) {
    store.set((s) => ({ ...s, movimentosBanco: [{ tipo: 'Ajuste de saldo', desc: `28/11, ${nomeDa(bankId)}: ${motivo}`, valor: Math.abs(valor) }, ...s.movimentosBanco] }));
  },
  async retirada(origem, valor, motivo) {
    store.set((s) => ({ ...s, movimentosBanco: [{ tipo: 'Retirada pessoal', desc: `28/11, ${nomeDa(origem).toLowerCase()}: ${motivo}`, valor }, ...s.movimentosBanco] }));
  },
  async maquininha() {
    return structuredClone(maquininha);
  },
  async conciliar(c) {
    const itens = maquininha.recebiveis.filter((r) => c.itens.includes(r.id));
    const bruto = itens.reduce((t, r) => t + r.valor, 0);
    maquininha.recebiveis = maquininha.recebiveis.filter((r) => !c.itens.includes(r.id));
    maquininha.conciliacoes.unshift({ id: `c${nextId++}`, creditado: c.creditado, taxa: Math.round((bruto - c.creditado) * 100) / 100, creditadoEm: c.data.slice(0, 5), conta: nomeDa(c.contaDestino), referencia: c.referencia || null, autor: 'Valdeci' });
  },
  async definirTaxas(taxas) {
    maquininha.taxas = taxas;
  },
  async repasses() {
    return structuredClone(repasses);
  },
  async repassar(r) {
    const cat = repasses[r.categoria];
    if (r.valor > cat.disponivel) throw new Error('Acima do disponível para repasse');
    cat.repassado += r.valor;
    cat.disponivel = Math.round((cat.disponivel - r.valor) * 100) / 100;
    repasses.historico.unshift({ id: `h${nextId++}`, categoria: r.categoria, valor: r.valor, pessoa: repasses.pessoas.find((p) => p.id === r.pessoaId)?.nome ?? '', quando: '28/11', origem: r.origem === 'caixa' ? 'caixa' : 'conta', autor: 'Valdeci' });
  },
  async adiantar(a) {
    const p = repasses.adiantamentos.find((x) => x.pessoaId === a.pessoaId);
    if (p) p.saldo += a.valor;
    else repasses.adiantamentos.push({ pessoaId: a.pessoaId, nome: repasses.pessoas.find((x) => x.id === a.pessoaId)?.nome ?? '', saldo: a.valor });
  },
  async acertarAdiantamento(a) {
    const p = repasses.adiantamentos.find((x) => x.pessoaId === a.pessoaId);
    if (!p || a.valor > p.saldo) throw new Error('Maior que o saldo de adiantamento');
    p.saldo -= a.valor;
  },
  async receber() {
    throw new Error('Na demonstração, os recebíveis não são baixados.');
  },
};
