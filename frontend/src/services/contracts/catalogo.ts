import type { Catalogo } from '@/domain/catalogo';

/**
 * Catálogo do salão e do balcão (Novo pedido, Mesas). Hoje separado de
 * `produtos` e do cardápio do cliente, como no design (D-02, D-15).
 */
export interface CatalogoService {
  getCatalogo(): Promise<Catalogo>;
}
