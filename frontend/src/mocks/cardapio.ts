/** Cardápio digital do cliente (link público). Preços do cardápio, com promoção ativa. */
export interface MenuProduct {
  id: string;
  cat: 'pizzas' | 'bebidas' | 'refeicoes';
  nome: string;
  desc: string;
  preco: number;
  old?: number;
  tag?: string;
  off?: string;
  hour?: string;
}

const P = (id: string, cat: MenuProduct['cat'], nome: string, desc: string, preco: number, extra: Partial<MenuProduct> = {}): MenuProduct => ({ id, cat, nome, desc, preco, ...extra });

export const MENU: MenuProduct[] = [
  P('g1', 'pizzas', 'Pizza G calabresa', 'Calabresa fatiada, cebola e azeitona. 8 fatias.', 54.9, { old: 64.9, tag: 'Promoção' }),
  P('g2', 'pizzas', 'Pizza G portuguesa', 'Presunto, ovo, cebola, ervilha e mussarela.', 72.9),
  P('g3', 'pizzas', 'Pizza G frango com catupiry', 'Frango desfiado e catupiry original.', 69.9),
  P('g4', 'pizzas', 'Pizza G mussarela', 'Mussarela, tomate e orégano.', 59.9),
  P('m4', 'pizzas', 'Pizza M atum', 'Atum, cebola e mussarela. 6 fatias.', 54.9, { off: 'Acabou hoje' }),
  P('m5', 'pizzas', 'Pizza M chocolate', 'Chocolate ao leite e granulado.', 47.9),
  P('b1', 'bebidas', 'Coca-Cola 2 L', 'Gelada.', 14.0),
  P('b2', 'bebidas', 'Guaraná 2 L', 'Gelado.', 12.0),
  P('b3', 'bebidas', 'Suco de laranja 500 ml', 'Natural, feito na hora.', 9.9),
  P('r1', 'refeicoes', 'Prato do dia', 'Arroz, feijão, salada e mistura do dia.', 26.9, { hour: 'Das 11h às 15h' }),
  P('r2', 'refeicoes', 'Marmitex grande', 'Arroz, feijão, farofa, salada e duas misturas.', 24.9, { hour: 'Das 11h às 15h' }),
];

export const MENU_CATS: Array<{ id: MenuProduct['cat']; label: string }> = [
  { id: 'pizzas', label: 'Pizzas' },
  { id: 'bebidas', label: 'Bebidas' },
  { id: 'refeicoes', label: 'Refeições do almoço' },
];

export const MENU_CLIENTE = {
  nome: 'Luciana',
  telefone: '(35) 99812-4470',
  enderecos: [
    { id: 'casa', l1: 'Rua Tiradentes, 1.120', l2: 'Centro, casa', taxa: 8 },
    { id: 'trabalho', l1: 'Av. Brasil, 2.050, sala 4', l2: 'Jardim América, trabalho', taxa: 10 },
  ],
};

export const RESTAURANTE_TEL = '(35) 3221-4080';
