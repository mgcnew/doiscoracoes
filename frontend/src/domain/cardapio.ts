/** Cardápio digital do cliente (link público). Preços do cardápio, com promoção ativa (D-02). */

/** Com a API, a categoria do catálogo; no simulado, as do design. */
export type MenuCat = string;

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
  /** FOT-001: foto do produto no cartão e ao abrir. */
  foto?: string;
  /** Pizza por tamanho: as linhas do mesmo sabor têm o mesmo grupo (o produto) e o nome do tamanho. */
  grupo?: string;
  tamanho?: string;
}

/** Nome no carrinho e no pedido: "Calabresa, Tradicional". */
export const nomeDoItem = (p: Pick<MenuProduct, 'nome' | 'tamanho'>) => (p.tamanho ? `${p.nome}, ${p.tamanho}` : p.nome);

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
  /** C-05: fora do horário o cliente vê o cardápio, mas não pede. */
  aberto: boolean;
  /** "23:30" quando aberto. */
  ateHora: string | null;
  /** Taxa de entrega do cardápio, em reais, até o cálculo pela rota. */
  taxaEntrega: number | null;
  /** C-Q16.1: feriados e datas especiais dos próximos 7 dias ("25/12, Natal: fechado"). */
  avisos?: string[];
}

/** O que o cliente envia (FIN-035: o pagamento é intenção). */
export interface PedidoCardapio {
  /** Gerada no aparelho: reenviar não duplica, e serve para acompanhar. */
  chave: string;
  modo: 'delivery' | 'retirada';
  nome: string;
  telefone: string;
  endereco: string;
  /** CLI-004: cidade do endereço em campos; outra cidade não é aceita. */
  cidade?: string;
  /** CLI-005: nome que a pessoa deu ao endereço (Casa, Trabalho...). */
  enderecoRotulo?: string;
  pagamento: 'pix' | 'dinheiro' | 'cartao';
  /** Reais. */
  trocoPara: number | null;
  itens: Array<{ id: string; q: number; nome: string; preco: number }>;
  /** D-13: aceitou receber avisos deste pedido pelo WhatsApp. */
  whatsapp: boolean;
}

export interface Acompanhamento {
  numero: number;
  etapa: string;
  situacao: string;
  /** Reais. */
  total: number;
  modo: 'delivery' | 'retirada';
  /** FOT-001: com o pedido na rua, quem vai entregar. */
  entregador?: { nome: string; foto: string | null } | null;
}
