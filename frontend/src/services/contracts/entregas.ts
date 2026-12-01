import type { Delivery, Rider } from '@/domain/entregas';

export interface EntregasState {
  deliveries: Delivery[];
  acertados: Record<string, 'caixa' | 'pix'>;
  riders: Rider[];
  /** Acertos de dias anteriores, por entregador. */
  acertosAnteriores: Record<string, Array<{ dia: string; info: string; valor: number }>>;
}

/** Entregas, devolução de dinheiro e acerto de taxas. Futuro: backend + app do entregador. */
export interface EntregasService {
  snapshot(): EntregasState;
  subscribe(listener: () => void): () => void;
  /** Entregador ligado à pessoa da sessão. */
  riderDoUsuario(userId: string): Rider;
  enviar(id: number, riderId: string): Promise<void>;
  marcarEntregue(id: number): Promise<void>;
  receberDinheiro(riderId: string): Promise<number>;
  acertar(riderId: string, forma: 'caixa' | 'pix', valor: number): Promise<void>;
}
