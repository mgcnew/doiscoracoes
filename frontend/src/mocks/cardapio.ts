/** Cardápio digital do cliente (link público). Preços do cardápio, com promoção ativa. */
import type { Cardapio, ComplementoCardapio, MenuCat, MenuProduct } from '@/domain/cardapio';

const P = (id: string, cat: MenuCat, nome: string, desc: string, preco: number, extra: Partial<MenuProduct> = {}): MenuProduct => ({ id, cat, nome, desc, preco, ...extra });

// Pizzas em dois tamanhos, como no restaurante (Broto e Tradicional): uma linha por tamanho, agrupadas no cartão.
const pizza = (id: string, nome: string, desc: string, broto: number, tradicional: number, extra: Partial<MenuProduct> = {}, extraTradicional: Partial<MenuProduct> = {}): MenuProduct[] => [
  P(`${id}|broto`, 'pizzas', nome, desc, broto, { grupo: id, tamanho: 'Broto', tamanhoId: 'broto', ...extra }),
  P(`${id}|tradicional`, 'pizzas', nome, desc, tradicional, { grupo: id, tamanho: 'Tradicional', tamanhoId: 'tradicional', ...extra, ...extraTradicional }),
];

export const MENU: MenuProduct[] = [
  ...pizza('calabresa', 'Calabresa', 'Calabresa fatiada, cebola e azeitona.', 44.9, 54.9, {}, { old: 64.9, tag: 'Promoção' }),
  ...pizza('portuguesa', 'Portuguesa', 'Presunto, ovo, cebola, ervilha e mussarela.', 52.9, 72.9),
  ...pizza('frango', 'Frango com catupiry', 'Frango desfiado e catupiry original.', 49.9, 69.9),
  ...pizza('mussarela', 'Mussarela', 'Mussarela, tomate e orégano.', 42.9, 59.9),
  ...pizza('atum', 'Atum', 'Atum, cebola e mussarela.', 49.9, 64.9, { off: 'Acabou hoje' }),
  ...pizza('chocolate', 'Chocolate', 'Chocolate ao leite e granulado.', 39.9, 47.9),
  P('b1', 'bebidas', 'Coca-Cola 2 L', 'Gelada.', 14.0),
  P('b2', 'bebidas', 'Guaraná 2 L', 'Gelado.', 12.0),
  P('b3', 'bebidas', 'Suco de laranja 500 ml', 'Natural, feito na hora.', 9.9),
  P('r1', 'refeicoes', 'Prato do dia', 'Arroz, feijão, salada e mistura do dia.', 26.9, { hour: 'Das 11h às 15h' }),
  P('r2', 'refeicoes', 'Marmitex grande', 'Arroz, feijão, farofa, salada e duas misturas.', 24.9, { hour: 'Das 11h às 15h' }),
];

/** CAR-003: bordas com preço por tamanho e adicionais de preço único, para as pizzas. */
export const MENU_COMPLEMENTOS: ComplementoCardapio[] = [
  { id: 'borda-catupiry', tipo: 'borda', nome: 'Borda de catupiry', padrao: true, categorias: ['pizzas'], precos: [{ tamanhoId: 'broto', preco: 8 }, { tamanhoId: 'tradicional', preco: 12 }] },
  { id: 'borda-cheddar', tipo: 'borda', nome: 'Borda de cheddar', categorias: ['pizzas'], precos: [{ tamanhoId: 'broto', preco: 8 }, { tamanhoId: 'tradicional', preco: 12 }] },
  { id: 'bacon', tipo: 'adicional', nome: 'Bacon', categorias: ['pizzas'], precos: [{ tamanhoId: null, preco: 6 }] },
  { id: 'ovo', tipo: 'adicional', nome: 'Ovo', categorias: ['pizzas'], precos: [{ tamanhoId: null, preco: 3 }] },
  { id: 'cebola', tipo: 'adicional', nome: 'Cebola extra', categorias: ['pizzas'], precos: [{ tamanhoId: null, preco: 2 }] },
];

/** PRM-001: carrossel da demonstração: uma promoção com desconto e uma divulgação que leva à categoria. */
export const MENU_PROMOCOES: NonNullable<Cardapio['promocoes']> = [
  { id: 'pr-calabresa', nome: 'Calabresa Tradicional por R$ 54,90', descricao: 'Antes R$ 64,90. Só no delivery e na retirada.', tipo: 'preco_fixo', imagem: null, link: { tipo: 'produto', id: 'calabresa' } },
  { id: 'pr-almoco', nome: 'Almoço caseiro todo dia', descricao: 'Prato do dia e marmitex, das 11h às 15h.', tipo: 'divulgacao', imagem: null, link: { tipo: 'categoria', id: 'refeicoes' } },
];

export const MENU_CATS: Cardapio['categorias'] = [
  { id: 'pizzas', label: 'Pizzas' },
  { id: 'bebidas', label: 'Bebidas' },
  { id: 'refeicoes', label: 'Refeições do almoço' },
];

export const MENU_CLIENTE: Cardapio['cliente'] = {
  nome: 'Luciana',
  telefone: '(35) 99812-4470',
  enderecos: [
    { id: 'casa', l1: 'Rua Tiradentes, 1.120', l2: 'Centro, casa', taxa: 8 },
    { id: 'trabalho', l1: 'Av. Brasil, 2.050, sala 4', l2: 'Jardim América, trabalho', taxa: 10 },
  ],
};

export const RESTAURANTE_TEL = '(35) 3221-4080';
