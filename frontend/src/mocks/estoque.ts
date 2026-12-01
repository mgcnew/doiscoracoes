import type { StockItem } from '@/domain/estoque';

const M = (tipo: string, onde: string, valor: number) => ({ tipo, onde, valor });

export const STOCK: StockItem[] = [
  { id: 'coca', nome: 'Coca-Cola 2 L', cat: 'Bebida', u: 'un', q: 6, min: 12, contagem: 'Hoje 14h, Vanessa', contadoCurto: 'hoje, 14h', autoBaixa: true, noCardapio: true, movs: [M('Venda', 'Hoje 20h38, pedido #1051', -1), M('Contagem', 'Hoje 14h, Vanessa, eram 9 no sistema', -3), M('Venda', 'Hoje 12h50, pedido #1018', -1), M('Entrada', '20/11, NF-e 4821', 36)] },
  { id: 'muss', nome: 'Mussarela', cat: 'Ingrediente', u: 'kg', q: 3.2, min: 5, contagem: 'Ontem 23h40, Rafael', contadoCurto: 'ontem', autoBaixa: false, noCardapio: null, movs: [M('Contagem', 'Ontem 23h40, Rafael', -1.85), M('Entrada', '02/11, NF-e 11820', 60)] },
  { id: 'guar', nome: 'Guaraná 2 L', cat: 'Bebida', u: 'un', q: 14, min: 10, contagem: 'Hoje 14h, Vanessa', contadoCurto: 'hoje, 14h', autoBaixa: true, noCardapio: true, movs: [M('Venda', 'Hoje 20h05, pedido #1045', -1), M('Contagem', 'Hoje 14h, Vanessa', 0)] },
  { id: 'cerv', nome: 'Cerveja 600 ml', cat: 'Bebida', u: 'un', q: 31, min: 24, contagem: 'Quinta, Valdeci', contadoCurto: 'quinta', autoBaixa: true, noCardapio: true, movs: [M('Venda', 'Hoje, mesa 3', -2)] },
  { id: 'lata', nome: 'Refrigerante lata', cat: 'Bebida', u: 'un', q: 22, min: 24, contagem: 'Hoje 14h, Vanessa', contadoCurto: 'hoje, 14h', autoBaixa: true, noCardapio: true, movs: [M('Venda', 'Hoje, 4 vendas', -4)] },
  { id: 'cala', nome: 'Calabresa', cat: 'Ingrediente', u: 'kg', q: 2.8, min: 2, contagem: 'Ontem 23h40, Rafael', contadoCurto: 'ontem', autoBaixa: false, noCardapio: null, movs: [M('Entrada', '25/11, Atacarejo Bom Preço', 8)] },
  { id: 'fari', nome: 'Farinha de trigo', cat: 'Ingrediente', u: 'kg', q: 18.5, min: 10, contagem: 'Terça, Vanessa', contadoCurto: 'terça', autoBaixa: false, noCardapio: null, movs: [M('Entrada', '25/11, Atacarejo Bom Preço', 25)] },
  { id: 'emb', nome: 'Caixa de pizza G', cat: 'Embalagem', u: 'un', q: 140, min: 100, contagem: 'Terça, Vanessa', contadoCurto: 'terça', autoBaixa: false, noCardapio: null, movs: [M('Entrada', '25/11, Atacarejo Bom Preço', 200)] },
];
