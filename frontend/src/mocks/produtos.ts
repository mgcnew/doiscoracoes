export type ProdCat = 'G' | 'M' | 'B' | 'R';
export type Turno = 'almoco' | 'noite';

export interface AdminProduct {
  id: string;
  cat: ProdCat;
  nome: string;
  desc: string;
  preco: number;
  hora: Turno[];
  stock: string;
  on: boolean;
  low?: boolean;
  auto?: boolean;
}

const P = (id: string, cat: ProdCat, nome: string, desc: string, preco: number, hora: Turno[], stock: string, on: boolean, extra: Partial<AdminProduct> = {}): AdminProduct => ({ id, cat, nome, desc, preco, hora, stock, on, ...extra });

export const ADMIN_PRODUCTS: AdminProduct[] = [
  P('g1', 'G', 'Pizza G calabresa', 'Em promoção até 29/11', 64.9, ['noite'], 'Sem controle', true),
  P('g2', 'G', 'Pizza G portuguesa', '8 fatias', 72.9, ['noite'], 'Sem controle', true),
  P('g3', 'G', 'Pizza G frango com catupiry', '8 fatias', 69.9, ['noite'], 'Sem controle', true),
  P('g4', 'G', 'Pizza G mussarela', '8 fatias', 59.9, ['noite'], 'Sem controle', true),
  P('g5', 'G', 'Pizza G quatro queijos', '8 fatias', 74.9, ['noite'], 'Sem controle', true),
  P('m4', 'M', 'Pizza M atum', '6 fatias', 54.9, ['noite'], 'Sem controle', false),
  P('m5', 'M', 'Pizza M chocolate', '6 fatias', 47.9, ['noite'], 'Sem controle', true),
  P('b1', 'B', 'Coca-Cola 2 L', 'Baixa automática', 14.0, ['almoco', 'noite'], '6 un, abaixo do mínimo', true, { low: true, auto: true }),
  P('b2', 'B', 'Guaraná 2 L', 'Baixa automática', 12.0, ['almoco', 'noite'], '14 un', true, { auto: true }),
  P('b4', 'B', 'Cerveja 600 ml', 'Baixa automática', 14.9, ['almoco', 'noite'], '31 un', true, { auto: true }),
  P('r1', 'R', 'Prato do dia', 'Muda conforme o dia', 26.9, ['almoco'], 'Sem controle', true),
  P('r2', 'R', 'Marmitex grande', 'Duas misturas', 24.9, ['almoco'], 'Sem controle', true),
];

export const PROD_CATS: Array<{ id: ProdCat; label: string }> = [
  { id: 'G', label: 'Pizzas grandes' },
  { id: 'M', label: 'Pizzas médias' },
  { id: 'B', label: 'Bebidas' },
  { id: 'R', label: 'Refeições' },
];

export const TURNO_LABEL: Record<Turno, string> = { almoco: 'Almoço, 11h às 15h', noite: 'Noite, 18h às 23h30' };

export interface Promo {
  id: string;
  nome: string;
  desc: string;
  datas: string;
  st: 'ativa' | 'pausada' | 'encerrada' | 'agendada' | 'rascunho';
}

export const PROMOS: Promo[] = [
  { id: 'p1', nome: 'Pizza G calabresa por R$ 54,90', desc: 'Banner no topo do cardápio, só no horário da noite', datas: 'De 23/11 a 29/11', st: 'ativa' },
  { id: 'p2', nome: 'Almoço completo por R$ 27,90', desc: 'Marmitex grande com refrigerante lata, destaque na lista', datas: 'De 16/11, sem data final', st: 'ativa' },
  { id: 'p3', nome: 'Segunda Pizza M atum pela metade', desc: 'Pausada: a Pizza M atum está indisponível hoje', datas: 'De 04/11, sem data final', st: 'pausada' },
  { id: 'p4', nome: 'Dia dos Pais', desc: 'Pizza G mais refrigerante 2 L', datas: 'De 07/08 a 09/08', st: 'encerrada' },
];
