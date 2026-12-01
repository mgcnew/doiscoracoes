/** Caixa do turno: regras puras (fundo fixo, movimentos, conferência). */

export type CashKind = 'abertura' | 'venda' | 'devolucao' | 'troco' | 'sangria' | 'despesa';
export type CashStep = 'abrir' | 'turno' | 'fechar' | 'fechado';

export interface CashMove {
  hora: string;
  kind: CashKind;
  desc: string;
  /** Positivo entra na gaveta, negativo sai. */
  valor: number;
}

export const FUNDO_FIXO = 200;

export const KIND_INFO: Record<CashKind, { tipo: string; tone: 'neutral' | 'success' | 'info' | 'warning' | 'danger' }> = {
  abertura: { tipo: 'Abertura com fundo fixo', tone: 'neutral' },
  venda: { tipo: 'Vendas em dinheiro', tone: 'success' },
  devolucao: { tipo: 'Dinheiro devolvido por motoboy', tone: 'success' },
  troco: { tipo: 'Adição de troco', tone: 'info' },
  sangria: { tipo: 'Sangria', tone: 'warning' },
  despesa: { tipo: 'Pagamento de despesa', tone: 'danger' },
};

const c = (v: number) => Math.round(v * 100);

/** Dinheiro que deve estar na gaveta: soma dos movimentos (inclui fundo fixo). */
export const esperadoNaGaveta = (moves: CashMove[]) => moves.reduce((s, m) => s + c(m.valor), 0) / 100;

/** Encontrado − esperado (negativo = faltou dinheiro). */
export const diferenca = (encontrado: number, esperado: number) => (c(encontrado) - c(esperado)) / 100;

export const temDiferenca = (dif: number) => Math.abs(c(dif)) >= 1;

/** Movimento a retirar: tudo o que passa do fundo fixo. */
export const movimentoARetirar = (encontrado: number) => Math.max(0, c(encontrado) - c(FUNDO_FIXO)) / 100;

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
  anterior: { quem: string; turno: string; fechouAs: string };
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
