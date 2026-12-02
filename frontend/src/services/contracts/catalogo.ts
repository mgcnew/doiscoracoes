import type { Catalogo } from '@/domain/catalogo';
import type { Canal, Catalogo as CatalogoCompleto, ItemMontado } from '@/domain/produtos';

/**
 * Catálogo para montar pedidos (Novo pedido, Mesas). `getCatalogo` é a lista simples que
 * as telas desenham (uma linha por pizza e tamanho); `completo` traz tamanhos, bordas e
 * adicionais para o meio a meio; `preco` calcula um item montado como o backend calcula.
 */
export interface CatalogoService {
  getCatalogo(): Promise<Catalogo>;
  completo(): Promise<CatalogoCompleto>;
  /** Preço unitário em centavos, antes do desconto manual, e a descrição do item. */
  preco(canal: Canal, item: ItemMontado): Promise<{ unitario: number; descricao: string }>;
}
