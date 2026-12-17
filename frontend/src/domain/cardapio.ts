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
  /** Id do tamanho (pizza), para o preço da borda e do adicional e para o meio a meio. */
  tamanhoId?: string;
  sabor?: string;
  /** CAT-001: com tamanhos, mas não é pizza (marmita, bebida): sem meio a meio. */
  semMeioAMeio?: true;
}

/** Borda ou adicional que o cliente pode pôr na pizza (CAR-003). Preços em reais. */
export interface ComplementoCardapio {
  id: string;
  tipo: 'borda' | 'adicional';
  nome: string;
  /** CAR-006: já vem marcada (Catupiry nas salgadas). */
  padrao?: boolean;
  /** `tamanhoId` nulo: o mesmo preço em todos os tamanhos. */
  precos: Array<{ tamanhoId: string | null; preco: number }>;
  categorias: string[];
}

/**
 * Uma linha do carrinho (CAR-003): a linha do cardápio (sabor e tamanho), o segundo sabor no
 * meio a meio (outra linha do mesmo tamanho), borda e adicionais, observação e quantidade.
 */
export interface ItemCarrinho {
  id: string;
  segundo?: string;
  complementos: string[];
  obs: string;
  q: number;
}

/** Itens iguais somam a quantidade; diferentes em qualquer escolha ficam separados. */
export const chaveDoItem = (i: Omit<ItemCarrinho, 'q'>) => JSON.stringify([i.id, i.segundo ?? '', [...i.complementos].sort(), i.obs.trim()]);

export const precoDoComplemento = (c: ComplementoCardapio, tamanhoId: string | undefined) =>
  (c.precos.find((x) => x.tamanhoId === (tamanhoId ?? null)) ?? c.precos.find((x) => x.tamanhoId === null))?.preco ?? null;

/** Bordas e adicionais que valem para a linha: da categoria do sabor e com preço no tamanho. */
export const complementosDe = (lista: ComplementoCardapio[] | undefined, p: MenuProduct) =>
  (lista ?? []).filter((c) => c.categorias.includes(p.cat) && precoDoComplemento(c, p.tamanhoId) !== null);

/** Preço de uma unidade: no meio a meio, o maior dos dois sabores (C-Q13); bordas e adicionais por fora. */
export function precoDoItem(produtos: MenuProduct[], complementos: ComplementoCardapio[] | undefined, i: Omit<ItemCarrinho, 'q'>): number {
  const p = produtos.find((x) => x.id === i.id);
  if (!p) return 0;
  const s = i.segundo ? produtos.find((x) => x.id === i.segundo) : undefined;
  const extras = i.complementos.reduce((t, id) => {
    const c = complementos?.find((x) => x.id === id);
    return t + (c ? (precoDoComplemento(c, p.tamanhoId) ?? 0) : 0);
  }, 0);
  return Math.round((Math.max(p.preco, s?.preco ?? 0) + extras) * 100) / 100;
}

/** "Meio Calabresa e meio Portuguesa, Tradicional + Borda catupiry, Bacon". */
export function descricaoDoItem(produtos: MenuProduct[], complementos: ComplementoCardapio[] | undefined, i: Omit<ItemCarrinho, 'q'>): string {
  const p = produtos.find((x) => x.id === i.id);
  if (!p) return i.id;
  const s = i.segundo ? produtos.find((x) => x.id === i.segundo) : undefined;
  const sabores = s ? `Meio ${p.nome} e meio ${s.nome}` : p.nome;
  const base = p.tamanho ? `${sabores}, ${p.tamanho}` : sabores;
  const extras = i.complementos.map((id) => complementos?.find((x) => x.id === id)?.nome).filter(Boolean);
  return extras.length ? `${base} + ${extras.join(', ')}` : base;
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
  /** CAR-003: bordas e adicionais disponíveis. */
  complementos?: ComplementoCardapio[];
  /** CAR-004: até 5 produtos (o id do grupo), os mais vendidos dos últimos 30 dias. */
  maisPedidos?: string[];
  /** PRM-001: promoções que valem agora, para o carrossel do topo. */
  promocoes?: PromocaoDoCardapio[];
}

/** PRM-001: um slide do carrossel. Sem imagem, a tela desenha o cartão da casa. */
export interface PromocaoDoCardapio {
  id: string;
  nome: string;
  descricao: string | null;
  tipo: 'percentual' | 'preco_fixo' | 'divulgacao';
  imagem: string | null;
  /** Para onde o toque leva: produto (abre o painel), categoria (vai até ela) ou nada. */
  link: { tipo: 'produto' | 'categoria' | 'nenhum'; id: string | null };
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
  itens: Array<{ id: string; segundo?: string; complementos?: string[]; obs?: string; q: number; nome: string; preco: number }>;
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
  /** FID-004: o adesivo e os troféus que este pedido rendeu; null sem cliente (mesa sem telefone). */
  conquistas?: ConquistasDoPedido | null;
}

export interface ConquistasDoPedido {
  /** null: o pedido não rendeu adesivo ou perdeu (recusado, cancelado, abaixo de R$ 40). */
  adesivo: { id: string; ano?: number } | null;
  trofeus: string[];
}
