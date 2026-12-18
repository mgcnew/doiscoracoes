/**
 * Catálogo único (D-02, C-10, C-11), no formato do backend (`backend/src/catalogo`).
 * Valores em **centavos** (invariante 13); a tela formata com `brlCentavos`.
 */

export type Canal = 'salao' | 'balcao' | 'retirada' | 'delivery';
export type Turno = 'almoco' | 'noite';

export const CANAIS: Array<{ id: Canal; label: string }> = [
  { id: 'salao', label: 'Salão' },
  { id: 'balcao', label: 'Balcão' },
  { id: 'retirada', label: 'Retirada' },
  { id: 'delivery', label: 'Delivery' },
];

export const TURNO_LABEL: Record<Turno, string> = { almoco: 'Almoço', noite: 'Noite' };

/** CAT-001: "pizza" e "tamanhos" têm preço por tamanho; só a pizza tem meio a meio e borda. */
export type TipoProduto = 'pizza' | 'tamanhos' | 'item' | 'peso';
export const porTamanho = (tipo: TipoProduto) => tipo === 'pizza' || tipo === 'tamanhos';
/** Categoria de pizza (com "pizza" no nome): o produto com tamanhos dela é pizza, com meio a meio. */
export const ehCategoriaDePizza = (nome: string) => /pizza/i.test(nome);

export interface Tamanho {
  id: string;
  nome: string;
  fatias: number | null;
}

export type CanalVenda = Canal | 'cardapio';
export interface Variacao {
  canaisVenda?: CanalVenda[];
  sabor?: string;
  disponivel?: boolean;
  id: string;
  /** Nulo no item de preço único. */
  tamanho: Tamanho | null;
  /** Preço normal. */
  base: number;
  /** Preço de agora, com a melhor promoção que vale (PRC-002). */
  preco: number;
  promocao: { id: string; nome: string } | null;
}

export interface Produto {
  id: string;
  /** CAR-006: número no cardápio (01 a 65), ou null. */
  numero?: number | null;
  nome: string;
  descricao: string | null;
  /** Pizza: preço por tamanho e meio a meio. Tamanhos: preço por tamanho, sem meio a meio. Item: preço único. */
  tipo: TipoProduto;
  disponivel: boolean;
  controlaEstoque: boolean;
  /** PED-005: aparece na tela da cozinha e na comanda (as bebidas, não). */
  vaiCozinha?: boolean;
  /** C-12: item de estoque que a venda baixa e quantas unidades (milésimos) por unidade vendida. */
  estoqueItemId?: string | null;
  estoqueQuantidade?: number;
  turnos: Turno[];
  diasVenda?: number[];
  foraDoDia?: boolean;
  variacoes: Variacao[];
  /** CAR-005 (cardápio público): produto do outro turno, com o aviso para o cliente. */
  foraDoTurno?: string;
  /** FOT-001: foto do produto (endereço na API, ou data: na demonstração). */
  foto?: string | null;
}

export interface CategoriaCatalogo {
  id: string;
  nome: string;
  /** CAT-001: os ids dos tamanhos da categoria, na ordem dos tamanhos. */
  tamanhos?: string[];
  produtos: Produto[];
}

/** Borda ou adicional (C-10): preço por tamanho (`tamanhoId` nulo vale para todos) e categorias em que combina. */
export interface Complemento {
  id: string;
  tipo: 'borda' | 'adicional';
  nome: string;
  disponivel: boolean;
  /** CAR-006: borda que já vem marcada (Catupiry nas salgadas). */
  padrao?: boolean;
  precos: PrecoDe[];
  categorias: string[];
}

export interface Catalogo {
  canal: Canal;
  tamanhos: Tamanho[];
  categorias: CategoriaCatalogo[];
  complementos?: Complemento[];
}

/** Item montado no Novo pedido: um ou dois sabores do mesmo tamanho, bordas, adicionais e desconto. */
export interface ItemMontado {
  sabores: string[];
  tamanhoId: string | null;
  complementos: string[];
  /** PRC-001: valor em centavos ou percentual em centésimos de ponto (1000 = 10%). */
  desconto?: { tipo: 'valor' | 'percentual'; valor: number; motivo: string };
}

/** CAR-006: "19 · Calabresa"; sem número, só o nome (igual ao servidor). */
export const nomeComNumero = (p: { nome: string; numero?: number | null }) => (p.numero ? `${String(p.numero).padStart(2, '0')} · ${p.nome}` : p.nome);

/** CAR-006: nas telas de venda o nome já vem com o número, e a busca acha pelo número. */
export const comNumeros = <C extends Catalogo>(c: C): C => ({
  ...c,
  categorias: c.categorias.map((cat) => ({ ...cat, produtos: cat.produtos.map((p) => ({ ...p, nome: nomeComNumero(p) })) })),
});

/** CAR-006: a borda que já vem marcada para a categoria, se houver. */
export const bordaPadrao = <T extends { tipo: string; padrao?: boolean; categorias: string[] }>(lista: T[] | undefined, categoria: string | undefined) =>
  categoria ? (lista ?? []).find((c) => c.tipo === 'borda' && c.padrao && c.categorias.includes(categoria)) : undefined;

/** Preço de um complemento no tamanho escolhido, se ele tiver. */
export function precoDoComplemento(c: Complemento, tamanhoId: string | null): number | null {
  return (c.precos.find((p) => p.tamanhoId === tamanhoId) ?? c.precos.find((p) => p.tamanhoId === null))?.centavos ?? null;
}

/** Mesmo cálculo do backend (PRC-001), para a tela mostrar antes de enviar. */
export function comDesconto(unitario: number, d: ItemMontado['desconto']): number {
  if (!d) return unitario;
  const desconto = d.tipo === 'valor' ? d.valor : Math.round((unitario * d.valor) / 10_000);
  return Math.max(0, unitario - desconto);
}

export interface PrecoDe {
  canaisVenda?: CanalVenda[];
  sabor?: string;
  /** Nulo no item de preço único. */
  tamanhoId: string | null;
  centavos: number;
}

export interface DadosProduto {
  nome: string;
  descricao: string | null;
  turnos: Turno[];
  diasVenda?: number[];
  controlaEstoque: boolean;
  /** PED-005: vai para a tela da cozinha e para a comanda. */
  vaiCozinha: boolean;
  estoqueItemId?: string | null;
  /** Milésimos: 1000 = uma unidade do item por venda. */
  estoqueQuantidade?: number;
  /** Ao editar (CAR-003 d): qualquer tipo e a categoria; os preços vão juntos. */
  tipo?: TipoProduto;
  categoriaId?: string;
  /** CAR-006: número no cardápio, único entre os ativos. */
  numero?: number | null;
}

export interface NovoProduto extends Omit<DadosProduto, 'tipo' | 'categoriaId'> {
  categoriaId: string;
  tipo: TipoProduto;
  precos: PrecoDe[];
}

export type SituacaoPromocao = 'ativa' | 'pausada' | 'rascunho' | 'agendada' | 'encerrada';

/** PRM-001: para onde o toque no carrossel do cardápio leva; nulo = o produto da promoção. */
export interface LinkDaPromocao {
  tipo: 'produto' | 'categoria' | 'nenhum';
  id: string | null;
}

export interface Promocao {
  id: string;
  nome: string;
  /** "divulgacao": sem desconto, só aparece no carrossel (PRM-001). */
  tipo: 'percentual' | 'preco_fixo' | 'divulgacao';
  /** Percentual em centésimos de ponto (1000 = 10%); preço fixo em centavos. */
  valor: number;
  /** aaaa-mm-dd */
  inicio: string;
  fim: string | null;
  diasSemana: number[];
  /** hh:mm:ss */
  horaInicio: string | null;
  horaFim: string | null;
  canais: Canal[];
  estado: 'ativa' | 'pausada' | 'rascunho';
  /** Pelas datas: agendada antes do início, encerrada depois do fim. */
  situacao: SituacaoPromocao;
  alvos: Array<{ produtoId: string; variacaoId: string | null }>;
  descricao?: string | null;
  /** Imagem do carrossel (endereço /fotos/... ou data: na demonstração). */
  imagem?: string | null;
  link?: LinkDaPromocao | null;
}

export interface NovaPromocao {
  nome: string;
  tipo: 'percentual' | 'preco_fixo' | 'divulgacao';
  valor: number;
  inicio: string;
  fim: string | null;
  /** hh:mm */
  horaInicio: string | null;
  horaFim: string | null;
  /** 0 = domingo … 6 = sábado. Com dias, a promoção vale toda semana nesses dias e não usa datas (PRC-004). */
  diasSemana: number[];
  canais: Canal[];
  estado: 'ativa' | 'rascunho';
  alvos: Array<{ produtoId: string; variacaoId: string | null }>;
  link?: LinkDaPromocao | null;
}

/** "Calabresa, Grande" ou só o nome no item de preço único. */
export function opcao(v: Variacao) {
  return [v.sabor, v.tamanho?.nome].filter(Boolean).join(' · ');
}

export function referencia(p: Produto, v: Variacao) {
  return v.sabor ? [p.id, v.tamanho?.id, v.id].join('|') : v.tamanho ? [p.id, v.tamanho.id].join('|') : p.id;
}

export function nomeDaVariacao(p: Produto, v: Variacao): string {
  return [p.nome, opcao(v)].filter(Boolean).join(', ');
}

/** dd/mm/aaaa → aaaa-mm-dd */
export function dataISO(br: string): string {
  const [d, m, a] = br.split('/');
  return `${a}-${m}-${d}`;
}

/** aaaa-mm-dd → dd/mm */
export function dataCurta(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

/** Resumo da vigência: "De 23/11 a 29/11, das 18h00 às 23h30". */
export const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const;

/** "Toda terça", "Terça e sexta", "Segunda a sexta". */
export function diasDaSemana(dias: number[]): string {
  const d = [...new Set(dias)].sort((a, b) => a - b);
  const nomes = d.map((i) => DIAS_SEMANA[i] ?? '');
  const [primeiro = '', ultimo = ''] = [nomes[0], nomes[nomes.length - 1]];
  if (d.length === 7) return 'Todos os dias';
  if (d.length === 1) return `${d[0] === 0 || d[0] === 6 ? 'Todo' : 'Toda'} ${primeiro.toLowerCase()}`;
  const seguidos = d.length > 2 && d.every((x, i) => i === 0 || x === (d[i - 1] ?? -9) + 1);
  if (seguidos) return `${primeiro} a ${ultimo.toLowerCase()}`;
  return `${nomes.slice(0, -1).map((n, i) => (i === 0 ? n : n.toLowerCase())).join(', ')} e ${ultimo.toLowerCase()}`;
}

export function vigencia(p: Pick<Promocao, 'inicio' | 'fim' | 'horaInicio' | 'horaFim' | 'diasSemana'>): string {
  const quando =
    p.diasSemana.length > 0
      ? `${diasDaSemana(p.diasSemana)}${p.fim ? `, até ${dataCurta(p.fim)}` : ''}`
      : `De ${dataCurta(p.inicio)}${p.fim ? ` a ${dataCurta(p.fim)}` : ', sem data final'}`;
  const h = (x: string) => x.slice(0, 5).replace(':', 'h');
  return p.horaInicio && p.horaFim ? `${quando}, das ${h(p.horaInicio)} às ${h(p.horaFim)}` : quando;
}

/**
 * Estrutura do catálogo para a administração (Produtos e cardápio): inclusive o que está desativado,
 * com quantos produtos ativos usam cada categoria e tamanho. Preços em centavos.
 */
export interface CategoriaAdm {
  id: string;
  nome: string;
  ordem: number;
  ativo: boolean;
  produtos: number;
  /** CAT-001: os ids dos tamanhos que a categoria usa. */
  tamanhos: string[];
}
export interface TamanhoAdm extends Tamanho {
  ordem: number;
  ativo: boolean;
  produtos: number;
}
export interface ComplementoAdm extends Complemento {
  ativo: boolean;
}
export interface EstruturaCatalogo {
  categorias: CategoriaAdm[];
  tamanhos: TamanhoAdm[];
  complementos: ComplementoAdm[];
}
export interface DadosComplemento {
  nome: string;
  /** CAR-006: só borda. */
  padrao?: boolean;
  precos: PrecoDe[];
  categorias: string[];
  ativo: boolean;
}

/** "M R$ 8,00 · G R$ 10,00" ou "R$ 6,00" (preço único). */
export function resumoPrecos(precos: PrecoDe[], tamanhos: Pick<Tamanho, 'id' | 'nome'>[]): string {
  const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  if (precos.length === 1 && precos[0]?.tamanhoId === null) return reais(precos[0].centavos);
  return precos
    .map((p) => `${tamanhos.find((t) => t.id === p.tamanhoId)?.nome ?? '?'} ${reais(p.centavos)}`)
    .join(' · ');
}
