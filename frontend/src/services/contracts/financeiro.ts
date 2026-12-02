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
  /** De onde sai um pagamento: as contas financeiras e o caixa do turno. */
  origens: Array<{ value: string; label: string }>;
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
  /** Paga: de qual conta saiu, ou 'caixa'. */
  origem?: string;
}

/**
 * Financeiro dos proprietários. O sistema não acessa banco: com a API, o saldo é calculado pelos
 * lançamentos e o do extrato é informado por uma pessoa (FIN-014). Valores em reais.
 */
export interface FinanceiroService {
  snapshot(): FinanceiroState;
  subscribe(listener: () => void): () => void;
  /** Pagamento parcial ou total (FIN-017). `origem` é o id da conta financeira ou 'caixa'; data dd/mm/aaaa. */
  marcarPaga(id: string, origem: string, data: string, valor: number): Promise<void>;
  /** Desfaz o último pagamento por reversão (FIN-050). */
  desmarcarPaga(id: string): Promise<void>;
  novaConta(c: NovaConta): Promise<void>;
  registrarDespesa(d: NovaDespesa): Promise<void>;
  informarSaldo(bankId: string, valor: number, por: string): Promise<void>;
  /** FIN-014: só os proprietários; saldo inicial em reais, data dd/mm/aaaa. */
  criarConta(c: { nome: string; tipo: 'banco' | 'maquininha' | 'outra'; saldoInicial: number; desde: string; recebePix: boolean }): Promise<void>;
  /** FIN-013: transferência entre contas financeiras. */
  transferir(de: string, para: string, valor: number, descricao: string): Promise<void>;
  /** FIN-006: baixa parcial ou total de um recebível. */
  receber(id: string, valor: number, meio: 'dinheiro' | 'pix'): Promise<void>;
}
