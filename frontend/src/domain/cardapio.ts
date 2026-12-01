/** Cardápio digital do cliente (link público). Preços do cardápio, com promoção ativa (D-02). */

export type MenuCat = 'pizzas' | 'bebidas' | 'refeicoes';

export interface MenuProduct {
  id: string;
  cat: MenuCat;
  nome: string;
  desc: string;
  preco: number;
  old?: number;
  tag?: string;
  off?: string;
  hour?: string;
}

export interface EnderecoCliente {
  id: string;
  l1: string;
  l2: string;
  taxa: number;
}

export interface Cardapio {
  produtos: MenuProduct[];
  categorias: Array<{ id: MenuCat; label: string }>;
  /** Cliente reconhecido pelo telefone (no protótipo, sempre a Luciana). */
  cliente: { nome: string; telefone: string; enderecos: EnderecoCliente[] };
  telefoneRestaurante: string;
}
