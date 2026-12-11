import type { Comanda, Cupom, TipoComanda } from '@/domain/impressao';

/** Um trabalho da fila: comanda da cozinha ou, no despacho do delivery, o cupom do cliente (INT-004). */
export type Impressao = { id: string; tipo: TipoComanda; comanda: Comanda } | { id: string; tipo: 'cupom'; cupom: Cupom };

/**
 * Comandas na Celark do caixa (INT-003). Uma fila no servidor: cada comanda sai uma vez, mesmo
 * com mais de um computador na tela de impressão. Dados do restaurante para o cupom (C-Q09).
 */
export interface ImpressaoService {
  pendentes(): Promise<Impressao[]>;
  /** Falso quando outro computador já imprimiu. */
  marcarImpressa(id: string): Promise<boolean>;
  restaurante(): Promise<Cupom['restaurante']>;
}
