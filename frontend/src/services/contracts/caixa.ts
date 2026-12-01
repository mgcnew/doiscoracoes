import type { CaixaInfo, CashMove, CashStep } from '@/domain/caixa';

export interface CaixaState {
  step: CashStep;
  moves: CashMove[];
  fechamento?: { encontrado: number; registro: string };
  info: CaixaInfo;
}

/**
 * Caixa por turno. Futuro: abertura/fechamento gravados no backend com
 * usuário, data e hora; despesas enviadas ao financeiro.
 */
export interface CaixaService {
  snapshot(): CaixaState;
  subscribe(listener: () => void): () => void;
  abrir(fundoConferido: number): Promise<void>;
  registrar(move: CashMove): Promise<void>;
  desfazerUltimo(): Promise<void>;
  irParaConferencia(): void;
  voltarAoTurno(): void;
  fechar(encontrado: number, registro: string): Promise<void>;
  novoTurno(): void;
}
