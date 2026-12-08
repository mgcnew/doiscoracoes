/** Caixa do turno: regras puras (fundo variável, movimentos, conferência). */

export type CashKind = 'abertura' | 'venda' | 'devolucao' | 'troco' | 'sangria' | 'despesa' | 'reversao' | 'estorno' | 'remuneracao' | 'fiado' | 'repasse' | 'retirada' | 'fundo' | 'fundoVolta';
export type CashStep = 'abrir' | 'turno' | 'fechar' | 'fechado';

export interface CashMove {
  hora: string;
  kind: CashKind;
  desc: string;
  /** Positivo entra na gaveta, negativo sai. */
  valor: number;
  /** Com a API: id do movimento, para desfazer por reversão (invariante 9). */
  id?: string;
  categoria?: string;
  /** Já corrigido por uma reversão. */
  revertido?: boolean;
  /** Lançado depois, com o horário real (FIN-067). */
  lancadoDepois?: boolean;
}

export const KIND_INFO: Record<CashKind, { tipo: string; tone: 'neutral' | 'success' | 'info' | 'warning' | 'danger' }> = {
  abertura: { tipo: 'Abertura com o fundo contado', tone: 'neutral' },
  venda: { tipo: 'Vendas em dinheiro', tone: 'success' },
  devolucao: { tipo: 'Dinheiro devolvido pelo entregador', tone: 'success' },
  troco: { tipo: 'Adição de troco', tone: 'info' },
  sangria: { tipo: 'Sangria', tone: 'warning' },
  despesa: { tipo: 'Pagamento de despesa', tone: 'danger' },
  reversao: { tipo: 'Lançamento desfeito', tone: 'neutral' },
  estorno: { tipo: 'Devolução ao cliente', tone: 'danger' },
  remuneracao: { tipo: 'Remuneração do entregador', tone: 'danger' },
  fiado: { tipo: 'Recebimento de fiado', tone: 'success' },
  repasse: { tipo: 'Pagamento a funcionário', tone: 'danger' },
  retirada: { tipo: 'Retirada pessoal', tone: 'warning' },
  fundo: { tipo: 'Fundo de troco do entregador', tone: 'warning' },
  fundoVolta: { tipo: 'Fundo de troco devolvido', tone: 'success' },
};

const c = (v: number) => Math.round(v * 100);

/** Dinheiro que deve estar na gaveta: soma dos movimentos (inclui o fundo de abertura). */
export const esperadoNaGaveta = (moves: CashMove[]) => moves.reduce((s, m) => s + c(m.valor), 0) / 100;

/** Encontrado − esperado (negativo = faltou dinheiro). */
export const diferenca = (encontrado: number, esperado: number) => (c(encontrado) - c(esperado)) / 100;

export const temDiferenca = (dif: number) => Math.abs(c(dif)) >= 1;

/** Fundo com que o turno abriu (FIN-009: variável, contado por quem assume). */
export const fundoDeAbertura = (moves: CashMove[]) => moves.find((m) => m.kind === 'abertura')?.valor ?? 0;

/** C-Q07: a sangria no fechamento é opcional; o que sobra fica na gaveta para o próximo turno. */
export const ficaNaGaveta = (encontrado: number, sangria: number) => Math.max(0, c(encontrado) - c(sangria)) / 100;

export type Motivo = '' | 'sei' | 'nao';

/** A diferença não impede o fechamento, mas exige motivo, justificativa (se souber) e ciência. */
export function podeFechar(dif: number, motivo: Motivo, ciente: boolean, justificativa: string): boolean {
  if (!temDiferenca(dif)) return true;
  if (!motivo || !ciente) return false;
  return motivo === 'nao' || justificativa.trim().length > 0;
}

export function rotuloDiferenca(dif: number, fmt: (v: number) => string): string {
  if (!temDiferenca(dif)) return 'Conferiu';
  return `${fmt(Math.abs(dif))} a ${dif < 0 ? 'menos' : 'mais'}`;
}

/** Movimentos que o operador lança durante o turno. */
export type CashFormKind = 'troco' | 'sangria' | 'despesa';

export interface CaixaTurno {
  operador: string;
  turno: string;
  abertoAs: string;
  fechaAs: string;
  /** Último fechamento: quem, quando e quanto deixou na gaveta (o fundo esperado da abertura). */
  anterior: { quem: string; turno: string; fechouAs: string; deixou: number | null } | null;
  /** Valor contado já preenchido no design; a API real pode não ter. */
  contadoPadrao: string;
}

export interface Fechamento {
  quando: string;
  quem: string;
  dif: number;
}

/** Dados do turno que não mudam com os movimentos. */
export interface CaixaInfo {
  turno: CaixaTurno;
  /** Recebido no turno fora da gaveta (Pix, cartões, vale). */
  outrasFormas: Array<{ nome: string; valor: number }>;
  historico: Fechamento[];
  categoriasDespesa: string[];
  /** Valores pré-preenchidos de cada diálogo, como no design. */
  sugestoes: Record<CashFormKind, { motivo: string; valor: string }>;
}
