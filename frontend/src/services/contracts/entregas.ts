import type { EntregaResumo, Entregador, Periodo } from '@/domain/entregas';
import type { PayMethod } from '@/domain/pagamento';

export interface EntregasState {
  prontos: EntregaResumo[];
  entregadores: Entregador[];
  carregado: boolean;
}

export interface MinhasEntregas extends Entregador {
  /** Períodos já encerrados, do mais recente para o mais antigo (FIN-046). */
  anteriores: Periodo[];
}

/**
 * Entregas, período e acerto do entregador. Erros chegam como Error com a mensagem; `codigo`
 * 'periodo_com_pendencias' e 'ciencia_obrigatoria' pedem a ciência de quem faz o acerto (FIN-057).
 */
export interface EntregasService {
  snapshot(): EntregasState;
  /** Com o servidor: já chegou a primeira carga? (a tela mostra o esqueleto até lá) */
  carregado?(): boolean;
  subscribe(listener: () => void): () => void;
  /** Tela do entregador: o próprio período, pendências e acertos anteriores. */
  minhas(): Promise<MinhasEntregas>;
  enviar(pedidoId: string, entregadorId: string): Promise<void>;
  /** "Entreguei e recebi": com `meio`, registra o que faltava receber do cliente. */
  concluir(pedidoId: string, pagamento: { chave: string; meio: PayMethod } | null): Promise<void>;
  /** O entregador entrega o dinheiro ou repassa o Pix; reduz as pendências mais antigas primeiro. */
  receberRepasse(entregadorId: string, r: { chave: string; valor: number; meio: 'dinheiro' | 'maquininha' | 'conta'; referencia?: string }): Promise<void>;
  iniciarPeriodo(entregadorId: string, ciente: boolean): Promise<void>;
  encerrarPeriodo(periodoId: string, justificativa: string | null): Promise<void>;
  pagarRemuneracao(periodoId: string, p: { chave: string; valor: number; meio: 'dinheiro' | 'pix' }): Promise<void>;
  ajustarRemuneracao(periodoId: string, a: { valor: number; motivo: string }): Promise<void>;
}
