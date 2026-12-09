/**
 * Cálculo de preço único do catálogo (seção 5.1 do Documento Mestre, passos 1 a 4).
 * Funções puras: quem chama carrega os dados. Pedidos, salão e cardápio usam só isto,
 * para o mesmo item nunca ter dois preços.
 */
import type { Canal } from '../db/schema.ts';

export const FUSO = 'America/Sao_Paulo';

export interface Promocao {
  id: string;
  nome: string;
  /** PRM-001: "divulgacao" não mexe no preço; só aparece no carrossel do cardápio. */
  tipo: 'percentual' | 'preco_fixo' | 'divulgacao';
  /** Percentual em centésimos de ponto (1000 = 10%); preço fixo em centavos; divulgação, zero. */
  valor: number;
  inicio: string;
  fim: string | null;
  diasSemana: number[];
  horaInicio: string | null;
  horaFim: string | null;
  canais: Canal[];
  estado: 'ativa' | 'pausada' | 'rascunho';
  /** Variação nula: vale para todas as variações do produto. */
  alvos: Array<{ produtoId: string; variacaoId: string | null }>;
  descricao?: string | null;
  /** PRM-001: imagem do carrossel (endereço /fotos/...). */
  imagem?: string | null;
  /** Ao tocar no carrossel: nulo = o produto da promoção. */
  link?: { tipo: 'produto' | 'categoria' | 'nenhum'; id: string | null } | null;
}

export interface Contexto {
  canal: Canal;
  instante: Date;
}

/** Data, dia da semana e hora no fuso do restaurante. */
export function horaLocal(instante: Date): { data: string; diaSemana: number; hora: string } {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: FUSO,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    })
      .formatToParts(instante)
      .map((p) => [p.type, p.value]),
  );
  const dias = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    data: `${partes.year}-${partes.month}-${partes.day}`,
    diaSemana: dias.indexOf(partes.weekday ?? ''),
    hora: `${partes.hour}:${partes.minute}:${partes.second}`,
  };
}

/**
 * Situação da promoção pelas datas: "agendada" antes do início, "encerrada" depois do fim.
 * Pausada e rascunho valem como estão.
 */
export function situacao(p: Pick<Promocao, 'estado' | 'inicio' | 'fim'>, instante: Date): 'ativa' | 'pausada' | 'rascunho' | 'agendada' | 'encerrada' {
  if (p.estado !== 'ativa') return p.estado;
  const { data } = horaLocal(instante);
  if (data < p.inicio) return 'agendada';
  if (p.fim && data > p.fim) return 'encerrada';
  return 'ativa';
}

/** A promoção vale neste canal, dia e horário? Horário que passa da meia-noite (18h às 2h) é aceito. */
export function promocaoValeAgora(p: Promocao, ctx: Contexto): boolean {
  if (situacao(p, ctx.instante) !== 'ativa' || !p.canais.includes(ctx.canal)) return false;
  const { diaSemana, hora } = horaLocal(ctx.instante);
  if (p.diasSemana.length > 0 && !p.diasSemana.includes(diaSemana)) return false;
  if (p.horaInicio && p.horaFim) {
    const dentro = p.horaInicio <= p.horaFim ? hora >= p.horaInicio && hora < p.horaFim : hora >= p.horaInicio || hora < p.horaFim;
    if (!dentro) return false;
  }
  return true;
}

/** Preço com a promoção. Nunca sobe o preço: um "preço fixo" acima do preço normal não vale. */
export function precoComPromocao(base: number, p: Pick<Promocao, 'tipo' | 'valor'>): number {
  if (p.tipo === 'divulgacao') return base;
  if (p.tipo === 'preco_fixo') return Math.min(base, p.valor);
  return Math.max(0, base - Math.round((base * p.valor) / 10_000));
}

export interface PrecoEfetivo {
  base: number;
  preco: number;
  promocao: { id: string; nome: string } | null;
}

/** PRC-002: entre as promoções que valem, só a de menor preço; nunca somadas. */
export function melhorPreco(alvo: { produtoId: string; variacaoId: string }, base: number, promocoes: Promocao[], ctx: Contexto): PrecoEfetivo {
  let melhor: PrecoEfetivo = { base, preco: base, promocao: null };
  for (const p of promocoes) {
    const acerta = p.alvos.some((a) => a.produtoId === alvo.produtoId && (a.variacaoId === null || a.variacaoId === alvo.variacaoId));
    if (p.tipo === 'divulgacao' || !acerta || !promocaoValeAgora(p, ctx)) continue;
    const preco = precoComPromocao(base, p);
    if (preco < melhor.preco) melhor = { base, preco, promocao: { id: p.id, nome: p.nome } };
  }
  return melhor;
}

export interface Sabor {
  produtoId: string;
  variacaoId: string;
  base: number;
}

export interface PrecoItem {
  /** Preço de cada sabor com a sua melhor promoção. */
  sabores: PrecoEfetivo[];
  /** Preço da pizza ou do item: o maior entre os sabores (C-Q13). */
  precoProduto: number;
  complementos: number;
  /** Preço unitário, antes de desconto manual. */
  unitario: number;
}

/**
 * Item do pedido: um sabor, ou dois no meio a meio (mesmo tamanho), mais bordas e adicionais.
 * C-Q13: meio a meio custa o maior dos preços efetivamente elegíveis, cada sabor com a
 * sua promoção, sem aplicar a mesma promoção duas vezes. Bordas e adicionais somam por fora.
 */
export function precoItem(sabores: Sabor[], complementos: number[], promocoes: Promocao[], ctx: Contexto): PrecoItem {
  if (sabores.length < 1 || sabores.length > 2) throw new Error('Um item tem um ou dois sabores');
  const precos = sabores.map((s) => melhorPreco(s, s.base, promocoes, ctx));
  const precoProduto = Math.max(...precos.map((p) => p.preco));
  const somaComplementos = complementos.reduce((t, c) => t + c, 0);
  return { sabores: precos, precoProduto, complementos: somaComplementos, unitario: precoProduto + somaComplementos };
}

export type DescontoManual = { tipo: 'valor'; centavos: number } | { tipo: 'percentual'; centesimos: number };

/** PRC-001: o desconto manual vem depois da promoção, sobre o preço já promocional, sem ficar negativo. */
export function aplicarDescontoManual(preco: number, d: DescontoManual): number {
  const desconto = d.tipo === 'valor' ? d.centavos : Math.round((preco * d.centesimos) / 10_000);
  return Math.max(0, preco - desconto);
}
