import type { CatalogoService } from '../contracts/catalogo';
import { CATALOG, CATALOG_CATS } from '@/mocks/catalogo';

export const mockCatalogo: CatalogoService = {
  async getCatalogo() {
    return { produtos: CATALOG, categorias: CATALOG_CATS };
  },
};
