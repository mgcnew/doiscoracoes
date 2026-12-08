/** Financeiro: contas a pagar, despesas e saldos informados. */
import type { Tone } from '@/components/ui';

export interface Bill {
  id: string;
  data: string;
  dia: string;
  /** Dias a partir de hoje (28/11 no protótipo). Negativo = vencida. */
  d: number;
  fornecedor: string;
  descricao: string;
  categoria: string;
  /** O que ainda falta pagar; numa conta quitada, o total. */
  valor: number;
  /** Com a API: valor da conta e quanto já foi pago (FIN-017, pagamento parcial). */
  total?: number;
  pago?: number;
  boleto: boolean;
  linhaDigitavel?: string;
  pagaEm?: string;
  conta?: string;
  /** FUN-002: conta de salário deste funcionário; paga-se pelo "Pagar salário" (FUN-004). */
  funcionarioId?: string;
  /** FNC-003: para corrigir a conta, o vencimento completo (dd/mm/aaaa) e a descrição como foi lançada. */
  vencimento?: string;
  descricaoLancada?: string | null;
}

/** FNC-003: o que se corrige numa conta a pagar ainda sem pagamento. */
export interface EdicaoConta {
  fornecedor: string;
  descricao: string | null;
  categoria: string;
  valor: number;
  /** dd/mm/aaaa */
  vencimento: string;
  linhaDigitavel: string | null;
}

/** FUN-004: o salário e o que o funcionário deve, em centavos. */
export interface SituacaoSalario {
  funcionario: string;
  /** O que falta pagar do salário. */
  restante: number;
  vencimento: string;
  descricao: string;
  /** O que ele deve hoje (adiantamentos e consumos ainda não descontados). */
  devido: number;
  debitos: Array<{ id: string; tipo: 'adiantamento' | 'consumo'; em: string; motivo: string; pedido: number | null; valor: number; emAberto: number }>;
}

export type BillFilter = 'vencidas' | 'sete' | 'todas' | 'pagas';

export const isPaid = (b: Bill) => !!b.pagaEm;

export function matchesBill(b: Bill, f: BillFilter): boolean {
  if (f === 'pagas') return isPaid(b);
  if (isPaid(b)) return false;
  if (f === 'vencidas') return b.d < 0;
  if (f === 'sete') return b.d <= 7;
  return true;
}

export function billStatus(b: Bill): { label: string; tone: Tone } {
  if (isPaid(b)) return { label: 'Paga', tone: 'success' };
  if (b.d < 0) return { label: 'Vencida', tone: 'danger' };
  if (b.d === 0) return { label: 'Vence hoje', tone: 'warning' };
  if (b.d <= 2) return { label: `Vence em ${b.d} dias`, tone: 'warning' };
  return { label: 'A vencer', tone: 'neutral' };
}

export const soma = (list: Bill[]) => Math.round(list.reduce((t, b) => t + b.valor * 100, 0)) / 100;

export const vencidas = (list: Bill[]) => list.filter((b) => !isPaid(b) && b.d < 0);
export const proximos7 = (list: Bill[]) => list.filter((b) => !isPaid(b) && b.d >= 0 && b.d <= 7);
export const pendentes = (list: Bill[]) => list.filter((b) => !isPaid(b));

/** Grupos da lista no celular: vencidas, segunda (até 2 dias) e semana (até 7). */
export function gruposCelular(list: Bill[]) {
  return [
    { id: 'venc', title: 'Vencida', danger: true, rows: list.filter((b) => b.d < 0) },
    { id: 'seg', title: 'Segunda-feira, 30/11', danger: false, rows: list.filter((b) => b.d >= 0 && b.d <= 2) },
    { id: 'semana', title: 'Até sábado, 05/12', danger: false, rows: list.filter((b) => b.d > 2 && b.d <= 7) },
  ];
}

/** Aviso de possível duplicidade ao cadastrar conta: mesmo fornecedor, valor e vencimento. */
export function possivelDuplicada(list: Bill[], fornecedor: string, valor: number, data: string): Bill | undefined {
  const f = fornecedor.trim().toLowerCase();
  return list.find((b) => b.fornecedor.toLowerCase() === f && Math.abs(b.valor - valor) < 0.005 && b.data === data.slice(0, 5));
}

export interface BankAccount {
  id: string;
  nome: string;
  saldo: number;
  informadoPor?: string;
  informadoEm: string;
  /** Dias desde a última informação; acima de 7 o design pede atualização. */
  diasDesde: number;
  /** Com a API: saldo inicial mais os lançamentos registrados (FIN-014). */
  calculado?: number;
  /** Selo da tela: banco escolhido (ver `domain/bancos.ts`) e tipo da conta. */
  banco?: string | null;
  tipo?: 'banco' | 'maquininha' | 'outra';
}

export const SALDO_DESATUALIZADO_DIAS = 7;

export interface ContaReceber {
  /** Com a API: fiado e outros recebíveis que se baixam aqui (FIN-006). */
  id?: string;
  nome: string;
  desc: string;
  valor: number;
  quando: string;
}

export interface DespesasMes {
  /** "novembro". */
  mes: string;
  total: number;
  fixas: number;
  variaveis: number;
  naoPagas: number;
  caixa: { saidas: number; total: number; maisFrequente: string; vezes: number };
  categorias: Array<{ nome: string; tipo: string; valor: number }>;
}

/** Transferência entre contas ou retirada, registrada por uma pessoa. */
export interface MovimentoBanco {
  tipo: string;
  desc: string;
  valor: number;
}
