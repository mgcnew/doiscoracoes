import type { StockItem } from '@/domain/estoque';

/** Estoque. Futuro: baixa automática pelas vendas, entradas pelas compras, leitor de código de barras. */
export interface EstoqueService {
  snapshot(): StockItem[];
  subscribe(listener: () => void): () => void;
  salvarContagem(id: string, contado: number, por: string): Promise<void>;
  definirDisponivel(id: string, disponivel: boolean): Promise<void>;
}
