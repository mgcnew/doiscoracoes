import type { BankAccount, Bill, ContaReceber, EdicaoConta, DespesasMes, MovimentoBanco, SituacaoSalario } from '@/domain/financeiro';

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

/** Recebível da maquininha até a conciliação (FIN-015). Valores em reais. */
export interface RecebivelMaquininha {
  id: string;
  meio: 'credito' | 'debito' | 'vale' | 'pix';
  /** Vale: a bandeira, quando informada (PAG-002). */
  bandeira?: string | null;
  origem: string;
  valor: number;
  esperado: number;
  /** "28/11 20h31". */
  quando: string;
  previsto: string | null;
  atrasado: boolean;
}

export interface Maquininha {
  recebiveis: RecebivelMaquininha[];
  conciliacoes: Array<{ id: string; creditado: number; taxa: number; creditadoEm: string; conta: string; referencia: string | null; autor: string }>;
  /** FIN-066: taxa em % e prazo em dias, opcionais por meio; "vale:<bandeira>" por bandeira (PAG-002). */
  taxas: Partial<Record<string, { taxa: number | null; prazoDias: number | null }>>;
}

export interface Repasses {
  servico: { recebido: number; repassado: number; disponivel: number };
  gorjeta: { recebido: number; repassado: number; disponivel: number };
  historico: Array<{ id: string; categoria: 'servico' | 'gorjeta'; valor: number; pessoa: string; quando: string; origem: 'caixa' | 'conta'; autor: string }>;
  adiantamentos: Array<{ pessoaId: string; nome: string; saldo: number }>;
  /** Para escolher a quem repassar. */
  pessoas: Array<{ id: string; nome: string }>;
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
  /** Com o servidor: já chegou a primeira carga? (a tela mostra o esqueleto até lá) */
  carregado?(): boolean;
  subscribe(listener: () => void): () => void;
  /** Pagamento parcial ou total (FIN-017). `origem` é o id da conta financeira ou 'caixa'; data dd/mm/aaaa. */
  marcarPaga(id: string, origem: string, data: string, valor: number): Promise<void>;
  /** Desfaz o último pagamento por reversão (FIN-050). */
  desmarcarPaga(id: string, motivo?: string): Promise<void>;
  /** FUN-004: o salário e o que o funcionário deve (só os proprietários). */
  situacaoSalario(id: string): Promise<SituacaoSalario>;
  /** FUN-004: paga o que falta do salário; `desconto` em centavos sai do que ele deve, o resto sai de `origem`. */
  pagarSalario(id: string, p: { desconto: number; origem: string; data: string }): Promise<void>;
  /** FUN-004: desfaz o pagamento do salário inteiro (o desconto volta ao que ele deve). */
  desfazerSalario(id: string): Promise<void>;
  novaConta(c: NovaConta): Promise<void>;
  /** FNC-003: corrige a conta ainda sem pagamento; conta paga se corrige desfazendo o pagamento antes. */
  editarConta(id: string, dados: EdicaoConta): Promise<void>;
  /** FNC-003: cancela, com motivo, a conta sem pagamento; ela sai das pendentes e dos totais. */
  cancelarConta(id: string, motivo: string): Promise<void>;
  registrarDespesa(d: NovaDespesa): Promise<void>;
  informarSaldo(bankId: string, valor: number, por: string): Promise<void>;
  /** FIN-014: só os proprietários; saldo inicial em reais, data dd/mm/aaaa. */
  criarConta(c: { nome: string; tipo: 'banco' | 'maquininha' | 'outra'; saldoInicial: number; desde: string; recebePix: boolean; recebeMaquininha: boolean; banco?: string | null }): Promise<void>;
  /** Troca o banco do selo de uma conta (só aparência). */
  definirBanco(bankId: string, banco: string | null): Promise<void>;
  /** FIN-013: transferência entre contas financeiras. */
  transferir(de: string, para: string, valor: number, descricao: string): Promise<void>;
  /** FIN-006: baixa parcial ou total de um recebível. */
  receber(id: string, valor: number, meio: 'dinheiro' | 'pix'): Promise<void>;
  /** FIN-014: só proprietários, com motivo. */
  ajustarSaldo(bankId: string, valor: number, motivo: string): Promise<void>;
  /** FIN-012: retirada pessoal de quem está usando, de uma conta (`origem` = id) ou do caixa. */
  retirada(origem: string, valor: number, motivo: string): Promise<void>;
  maquininha(): Promise<Maquininha>;
  /** Baixa os recebíveis escolhidos; a diferença vira taxa da operadora (FIN-066). Data dd/mm/aaaa. */
  conciliar(c: { itens: string[]; creditado: number; data: string; contaDestino: string; referencia: string }): Promise<void>;
  definirTaxas(taxas: Maquininha['taxas']): Promise<void>;
  repasses(): Promise<Repasses>;
  /** FIN-059, FIN-060: nunca acima do disponível da categoria. `origem` = id da conta ou 'caixa'. */
  repassar(r: { categoria: 'servico' | 'gorjeta'; pessoaId: string; valor: number; origem: string }): Promise<void>;
  adiantar(a: { pessoaId: string; valor: number; motivo: string; origem: string }): Promise<void>;
  acertarAdiantamento(a: { pessoaId: string; valor: number; motivo: string }): Promise<void>;
}
