import type { Comanda, Cupom, TipoComanda } from '@/domain/impressao';

/**
 * Comandas na Celark do caixa (INT-003). Uma fila no servidor: cada comanda sai uma vez, mesmo
 * com mais de um computador na tela de impressão. Dados do restaurante para o cupom (C-Q09).
 */
export interface ImpressaoService {
  pendentes(): Promise<Array<{ id: string; tipo: TipoComanda; comanda: Comanda }>>;
  /** Falso quando outro computador já imprimiu. */
  marcarImpressa(id: string): Promise<boolean>;
  restaurante(): Promise<Cupom['restaurante']>;
}
