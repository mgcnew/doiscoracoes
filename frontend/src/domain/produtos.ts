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

export interface Tamanho {
  id: string;
  nome: string;
  fatias: number | null;
}

export interface Variacao {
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
  nome: string;
  descricao: string | null;
  /** Pizza: preço por tamanho e meio a meio. Item: preço único. */
  tipo: 'pizza' | 'item' | 'peso';
  disponivel: boolean;
  controlaEstoque: boolean;
  /** C-12: item de estoque que a venda baixa e quantas unidades (milésimos) por unidade vendida. */
  estoqueItemId?: string | null;
  estoqueQuantidade?: number;
  turnos: Turno[];
  variacoes: Variacao[];
  /** FOT-001: foto do produto (endereço na API, ou data: na demonstração). */
  foto?: string | null;
}

export interface CategoriaCatalogo {
  id: string;
  nome: string;
  produtos: Produto[];
}

/** Borda ou adicional (C-10): preço por tamanho (`tamanhoId` nulo vale para todos) e categorias em que combina. */
export interface Complemento {
  id: string;
  tipo: 'borda' | 'adicional';
  nome: string;
  disponivel: boolean;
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
  /** Nulo no item de preço único. */
  tamanhoId: string | null;
  centavos: number;
}

export interface DadosProduto {
  nome: string;
  descricao: string | null;
  turnos: Turno[];
  controlaEstoque: boolean;
  estoqueItemId?: string | null;
  /** Milésimos: 1000 = uma unidade do item por venda. */
  estoqueQuantidade?: number;
  /** Ao editar: preço único ou por peso (pizza não troca). */
  tipo?: 'item' | 'peso';
}

export interface NovoProduto extends Omit<DadosProduto, 'tipo'> {
  categoriaId: string;
  tipo: 'pizza' | 'item' | 'peso';
  precos: PrecoDe[];
}

export type SituacaoPromocao = 'ativa' | 'pausada' | 'rascunho' | 'agendada' | 'encerrada';

export interface Promocao {
  id: string;
  nome: string;
  tipo: 'percentual' | 'preco_fixo';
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
}

export interface NovaPromocao {
  nome: string;
  tipo: 'percentual' | 'preco_fixo';
  valor: number;
  inicio: string;
  fim: string | null;
  /** hh:mm */
  horaInicio: string | null;
  horaFim: string | null;
  canais: Canal[];
  estado: 'ativa' | 'rascunho';
  alvos: Array<{ produtoId: string; variacaoId: string | null }>;
}

/** "Calabresa, Grande" ou só o nome no item de preço único. */
export function nomeDaVariacao(p: Produto, v: Variacao): string {
  return v.tamanho ? `${p.nome}, ${v.tamanho.nome}` : p.nome;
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
export function vigencia(p: Pick<Promocao, 'inicio' | 'fim' | 'horaInicio' | 'horaFim'>): string {
  const datas = `De ${dataCurta(p.inicio)}${p.fim ? ` a ${dataCurta(p.fim)}` : ', sem data final'}`;
  const h = (x: string) => x.slice(0, 5).replace(':', 'h');
  return p.horaInicio && p.horaFim ? `${datas}, das ${h(p.horaInicio)} às ${h(p.horaFim)}` : datas;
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
