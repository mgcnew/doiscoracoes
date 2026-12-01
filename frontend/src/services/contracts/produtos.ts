import type { AdminProduct, ProdCatInfo, Turno } from '@/domain/produtos';

export interface ProdutosState {
  produtos: AdminProduct[];
  categorias: ProdCatInfo[];
  /** Rótulo de cada turno de venda, com o horário (vem das Configurações). */
  turnos: Record<Turno, string>;
}

/**
 * Produtos e cardápio. Futuro: API + ligação com o estoque (baixa automática)
 * e com o cardápio do cliente; foto, novo produto e ordenação.
 */
export interface ProdutosService {
  snapshot(): ProdutosState;
  subscribe(listener: () => void): () => void;
  definirDisponivel(id: string, disponivel: boolean): Promise<void>;
  salvar(produto: AdminProduct): Promise<void>;
}
