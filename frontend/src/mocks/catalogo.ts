/** Catálogo usado no pedido do salão/balcão (tela "Novo pedido"). */
export type CatalogFlag = '' | 'indisp' | 'horario' | 'baixo';
export type CatalogCat = 'G' | 'M' | 'B' | 'R';

export interface CatalogProduct {
  id: string;
  cat: CatalogCat;
  nome: string;
  preco: number;
  flag: CatalogFlag;
}

const P = (id: string, cat: CatalogCat, nome: string, preco: number, flag: CatalogFlag = ''): CatalogProduct => ({ id, cat, nome, preco, flag });

export const CATALOG: CatalogProduct[] = [
  P('g1', 'G', 'Pizza G calabresa', 64.9), P('g2', 'G', 'Pizza G mussarela', 59.9), P('g3', 'G', 'Pizza G frango com catupiry', 69.9),
  P('g4', 'G', 'Pizza G portuguesa', 72.9), P('g5', 'G', 'Pizza G quatro queijos', 74.9), P('g6', 'G', 'Pizza G marguerita', 66.9),
  P('m1', 'M', 'Pizza M calabresa', 49.9), P('m2', 'M', 'Pizza M mussarela', 44.9), P('m3', 'M', 'Pizza M marguerita', 52.9),
  P('m4', 'M', 'Pizza M atum', 54.9, 'indisp'), P('m5', 'M', 'Pizza M chocolate', 47.9), P('m6', 'M', 'Pizza M frango com catupiry', 54.9),
  P('b1', 'B', 'Coca-Cola 2 L', 14.0, 'baixo'), P('b2', 'B', 'Guaraná 2 L', 12.0), P('b3', 'B', 'Suco de laranja 500 ml', 9.9),
  P('b4', 'B', 'Cerveja 600 ml', 14.9), P('b5', 'B', 'Água sem gás', 4.0), P('b6', 'B', 'Refrigerante lata', 6.0),
  P('r1', 'R', 'Prato do dia', 26.9, 'horario'), P('r2', 'R', 'Marmitex grande', 24.9, 'horario'), P('r3', 'R', 'Filé de frango grelhado', 32.9, 'horario'), P('r4', 'R', 'Feijoada (sábado)', 34.9, 'horario'),
];

export const CATALOG_CATS: Array<{ id: CatalogCat; label: string }> = [
  { id: 'G', label: 'Pizzas grandes' },
  { id: 'M', label: 'Pizzas médias' },
  { id: 'B', label: 'Bebidas' },
  { id: 'R', label: 'Refeições' },
];

/** Mesas ocupadas quando o design abre o "Novo pedido". */
export const MESAS_OCUPADAS = [2, 3, 7];

/** Cliente de delivery pré-selecionado no design. */
export const DELIVERY_CLIENTE = {
  iniciais: 'LM',
  nome: 'Luciana Moraes',
  tel: '(35) 99812-4470',
  endereco: 'Rua Tiradentes, 1.120, Centro',
  taxa: 8.0,
};
