/** Estoque: quantidades, mínimo e contagem. */

export type StockUnit = 'un' | 'kg' | 'l';
export type StockCat = 'Bebida' | 'Ingrediente' | 'Embalagem' | 'Limpeza' | 'Outro';

export interface StockMove {
  tipo: string;
  onde: string;
  valor: number;
}

export interface StockItem {
  id: string;
  nome: string;
  cat: StockCat;
  u: StockUnit;
  q: number;
  min: number;
  contagem: string;
  contadoCurto: string;
  /** Bebidas baixam sozinhas a cada venda; o resto por contagem. */
  autoBaixa: boolean;
  /** Com a API: custo médio por unidade, em reais (FIN-027). */
  custoMedio?: number;
  /** null = não aparece no cardápio digital (ingrediente). */
  noCardapio: boolean | null;
  movs: StockMove[];
  /** FIN-024: validade de referência (aaaa-mm-dd), com aviso; não bloqueia a venda. */
  validade?: string | null;
  validadeSituacao?: 'ok' | 'perto' | 'vencida' | null;
  /** C-12: produtos do cardápio que baixam este item, com quantas unidades por venda. */
  produtos?: Array<{ nome: string; quantidade: number }>;
}

export const fmtQtd = (v: number, u: StockUnit) =>
  u === 'un' ? `${v} un` : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(v) + ` ${u}`;

export const abaixoDoMinimo = (i: Pick<StockItem, 'q' | 'min'>) => i.q < i.min;

/** Diferença da contagem em relação ao sistema (3 casas para kg). */
export const ajuste = (contado: number, atual: number) => Math.round((contado - atual) * 1000) / 1000;

export type StockFilter = 'todos' | 'baixo' | 'bebida' | 'ingr';
export const STOCK_FILTERS: Record<StockFilter, (i: StockItem) => boolean> = {
  todos: () => true,
  baixo: abaixoDoMinimo,
  bebida: (i) => i.cat === 'Bebida',
  ingr: (i) => i.cat !== 'Bebida',
};
