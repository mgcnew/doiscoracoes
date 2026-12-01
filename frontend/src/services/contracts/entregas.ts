import type { Delivery } from '@/domain/entregas';

export interface EntregasState {
  deliveries: Delivery[];
  acertados: Record<string, 'caixa' | 'pix'>;
}

/** Entregas, devolução de dinheiro e acerto de taxas. Futuro: backend + app do entregador. */
export interface EntregasService {
  snapshot(): EntregasState;
  subscribe(listener: () => void): () => void;
  enviar(id: number, riderId: string): Promise<void>;
  marcarEntregue(id: number): Promise<void>;
  receberDinheiro(riderId: string): Promise<number>;
  acertar(riderId: string, forma: 'caixa' | 'pix', valor: number): Promise<void>;
}
