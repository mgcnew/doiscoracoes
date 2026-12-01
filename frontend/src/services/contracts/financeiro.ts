import type { BankAccount, Bill, ContaReceber, DespesasMes, MovimentoBanco } from '@/domain/financeiro';

export interface FinanceiroState {
  bills: Bill[];
  banks: BankAccount[];
  despesasRegistradas: Array<{ descricao: string; valor: number; data: string; categoria: string; tipo: string; paga: boolean }>;
  /** Pago no mês antes destas contas (as pagas na sessão somam por fora). */
  pagoNoMes: number;
  receber: ContaReceber[];
  despesasMes: DespesasMes;
  movimentosBanco: MovimentoBanco[];
  categorias: string[];
  /** Sugestões para o campo "Fornecedor ou descrição" da nova conta. */
  fornecedoresConta: string[];
}

export interface NovaConta {
  fornecedor: string;
  valor: number;
  vencimento: string;
  parcelas: number;
  linhaDigitavel?: string;
  repetirMensal: boolean;
  categoria: string;
}

export interface NovaDespesa {
  descricao: string;
  valor: number;
  data: string;
  categoria: string;
  tipo: 'Fixa' | 'Variável';
  paga: boolean;
}

/**
 * Financeiro dos proprietários. Os saldos são sempre "informados" por uma
 * pessoa: o sistema não acessa banco. Futuro: API + anexos de comprovante.
 */
export interface FinanceiroService {
  snapshot(): FinanceiroState;
  subscribe(listener: () => void): () => void;
  marcarPaga(id: number, conta: string, data: string, valor: number): Promise<void>;
  desmarcarPaga(id: number): Promise<void>;
  novaConta(c: NovaConta): Promise<void>;
  registrarDespesa(d: NovaDespesa): Promise<void>;
  informarSaldo(bankId: string, valor: number, por: string): Promise<void>;
}
