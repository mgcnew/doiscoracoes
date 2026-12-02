/** Financeiro fictício do Claude Design (hoje = sábado 28/11). */
import type { BankAccount, Bill, ContaReceber, DespesasMes, MovimentoBanco } from '@/domain/financeiro';

const B = (id: string, data: string, dia: string, d: number, fornecedor: string, descricao: string, categoria: string, valor: number, boleto = false): Bill => ({
  id, data, dia, d, fornecedor, descricao, categoria, valor, boleto,
});

export const BILLS: Bill[] = [
  B('1', '26/11', 'quinta', -2, 'Gás Fácil Distribuidora', 'Boleto, gás GLP', 'Gás e energia', 640.0, true),
  B('2', '30/11', 'segunda', 2, 'Distribuidora Serra Bebidas', 'Boleto da NF 4821', 'Bebidas', 1840.0, true),
  B('3', '30/11', 'segunda', 2, 'Laticínios Bom Pasto', 'Boleto, parcela 2 de 3', 'Alimentos', 2160.0, true),
  B('4', '30/11', 'segunda', 2, 'Energia elétrica', 'Conta de novembro', 'Gás e energia', 1378.55, true),
  B('5', '02/12', 'quarta', 4, 'Aluguel do salão', 'Transferência mensal', 'Aluguel e fixas', 4500.0),
  B('6', '05/12', 'sábado', 7, 'Internet e telefone', 'Débito automático', 'Aluguel e fixas', 149.9),
  B('7', '05/12', 'sábado', 7, 'Escritório de contabilidade', 'Boleto mensal', 'Aluguel e fixas', 650.0, true),
  B('8', '10/12', 'quinta', 12, 'Simples Nacional', 'Guia DAS de novembro', 'Impostos', 3412.18, true),
  B('9', '10/12', 'quinta', 12, 'Laticínios Bom Pasto', 'Boleto, parcela 3 de 3', 'Alimentos', 2160.0, true),
];

export const PAGO_NOVEMBRO = 38212.4;

export const RECEBER: ContaReceber[] = [
  { nome: 'Vendas no cartão de crédito', desc: 'Semana de 16 a 22/11, depositadas pela maquininha', valor: 7388.4, quando: 'previsto 22/12' },
  { nome: 'Vendas no cartão de crédito', desc: 'Semana de 23 a 28/11 até agora', valor: 6942.1, quando: 'previsto 29/12' },
  { nome: 'Repasse do vale-refeição', desc: 'Vendas de novembro', valor: 3000, quando: 'previsto 10/12' },
  { nome: 'Evento da Igreja Matriz', desc: 'Encomenda de 40 pizzas, metade paga', valor: 1100, quando: 'combinado 05/12' },
];

export const DESPESAS_MES: DespesasMes = {
  mes: 'novembro',
  total: 64318.45,
  fixas: 23130.55,
  variaveis: 41187.9,
  naoPagas: 12880.0,
  caixa: { saidas: 23, total: 1284.0, maisFrequente: 'Gelo', vezes: 11 },
  categorias: [
    { nome: 'Alimentos e ingredientes', tipo: 'variável', valor: 24810.3 },
    { nome: 'Funcionários e vales', tipo: 'fixa', valor: 14200.0 },
    { nome: 'Bebidas', tipo: 'variável', valor: 9402.6 },
    { nome: 'Aluguel e contas fixas', tipo: 'fixa', valor: 8930.55 },
    { nome: 'Gás e energia', tipo: 'variável', valor: 4120.0 },
    { nome: 'Outras', tipo: 'variável', valor: 1571.0 },
    { nome: 'Pequenas despesas do caixa', tipo: 'variável', valor: 1284.0 },
  ],
};

export const BANKS: BankAccount[] = [
  { id: 'principal', nome: 'Conta principal', saldo: 3900.0, informadoPor: 'Vanessa', informadoEm: '27/11', diasDesde: 1 },
  { id: 'maquininha', nome: 'Conta da maquininha', saldo: 6214.3, informadoPor: 'Valdeci', informadoEm: '28/11', diasDesde: 0 },
  { id: 'reserva', nome: 'Conta reserva', saldo: 1800.0, informadoEm: '20/11', diasDesde: 8 },
];

export const MOVIMENTOS_BANCO: MovimentoBanco[] = [
  { tipo: 'Transferência entre contas', desc: '26/11, da conta da maquininha para a conta principal, registrada por Valdeci', valor: 2000 },
  { tipo: 'Retirada pessoal', desc: '25/11, Valdeci, da conta reserva', valor: 1500 },
  { tipo: 'Transferência entre contas', desc: '18/11, da conta da maquininha para a conta principal, registrada por Vanessa', valor: 3500 },
];

export const CATEGORIAS_FIN = ['Alimentos', 'Bebidas', 'Gás e energia', 'Aluguel e fixas', 'Impostos', 'Manutenção', 'Funcionários', 'Outras'];
export const FORNECEDORES_CONTA = ['Escritório de contabilidade', 'Distribuidora Serra Bebidas', 'Laticínios Bom Pasto', 'Gás Fácil Distribuidora', 'Energia elétrica', 'Aluguel do salão', 'Internet e telefone', 'Simples Nacional'];
