import type { CaixaInfo, CashMove, CashStep } from '@/domain/caixa';

export interface CaixaState {
  step: CashStep;
  moves: CashMove[];
  fechamento?: { encontrado: number; registro: string; sangria: number };
  info: CaixaInfo;
  /**
   * CX-001: contagem às cegas. Sem isto (demonstração), vale o esperado somado dos movimentos.
   * Às cegas, `esperado` é null e os movimentos são só os lançados à mão.
   */
  conferencia?: { asCegas: boolean; esperado: number | null; contagens: number; primeira: number | null; ultima: number | null };
}

/** CX-001, FIN-016: devolução ao cliente pedida e ainda não feita. Valor em reais. */
export interface DevolucaoPendente {
  id: string;
  valor: number;
  meio: string;
  motivo: string;
  conta: string;
  /** Número de um pedido da conta, para abrir a devolução por lá. */
  numero: number | null;
  quando: string;
  pedidaPor: string;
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
  /** CX-001: contou às cegas; depois disto vê esperado e diferença. Uma recontagem só. */
  conferir(encontrado: number): Promise<void>;
  devolucoesPendentes(): Promise<DevolucaoPendente[]>;
}
