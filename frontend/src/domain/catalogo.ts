/** Catálogo usado no pedido do salão e do balcão (Novo pedido, Mesas). */

export type CatalogFlag = '' | 'indisp' | 'horario' | 'baixo';
export type CatalogCat = 'G' | 'M' | 'B' | 'R';

export interface CatalogProduct {
  id: string;
  cat: CatalogCat;
  nome: string;
  preco: number;
  flag: CatalogFlag;
}

export interface Catalogo {
  produtos: CatalogProduct[];
  categorias: Array<{ id: CatalogCat; label: string }>;
}
