import type { StockCat, StockItem, StockUnit } from '@/domain/estoque';

/** Estoque (FIN-020 a FIN-022). O saldo é a soma dos movimentos: contar registra o ajuste. */
export interface EstoqueService {
  snapshot(): StockItem[];
  subscribe(listener: () => void): () => void;
  salvarContagem(id: string, contado: number, por: string): Promise<void>;
  definirDisponivel(id: string, disponivel: boolean): Promise<void>;
  criarItem(i: { nome: string; cat: StockCat; u: StockUnit; min: number }): Promise<StockItem>;
  /** FIN-020: perda, quebra ou vencimento, com motivo. */
  registrarPerda(id: string, quantidade: number, motivo: string): Promise<void>;
}
