import type { CaixaInfo, CashMove, CashStep } from '@/domain/caixa';

export interface CaixaState {
  step: CashStep;
  moves: CashMove[];
  fechamento?: { encontrado: number; registro: string; sangria: number };
  info: CaixaInfo;
}

export interface Fechar {
  encontrado: number;
  motivo: 'sei' | 'nao' | null;
  justificativa: string;
  /** C-Q07: sangria opcional do excedente, com destino. */
  sangria: { valor: number; destino: string } | null;
}

/**
 * Caixa por turno. Com a API (`http/caixa.ts`), abertura, movimentos e fechamento ficam no
 * backend com pessoa, data e hora; "desfazer" é uma reversão vinculada. Erros chegam como Error.
 */
export interface CaixaService {
  snapshot(): CaixaState;
  /** Com o servidor: já chegou a primeira carga? (a tela mostra o esqueleto até lá) */
  carregado?(): boolean;
  subscribe(listener: () => void): () => void;
  /** FIN-009: fundo contado; diferente do que ficou na gaveta exige justificativa. */
  abrir(fundoContado: number, justificativa?: string): Promise<void>;
  /** Devolve um aviso quando a despesa passa do limite (FIN-010), sem bloquear. */
  registrar(move: CashMove): Promise<string | null>;
  desfazerUltimo(): Promise<void>;
  irParaConferencia(): void;
  voltarAoTurno(): void;
  fechar(f: Fechar): Promise<void>;
  novoTurno(): void;
}
