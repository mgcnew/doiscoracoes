import { sql, type Kysely } from 'kysely';
import { horarios } from '../cardapio/cardapio.ts';
import type { Horarios } from '../cardapio/horarios.ts';
import { horaLocal } from '../catalogo/preco.ts';
import type { Canal, Database } from '../db/schema.ts';
import { repartir, valorDoDesconto, type DescontoDaConta } from '../pagamentos/alocacao.ts';

/**
 * Vendas para o painel e os relatórios (FIN-058, REL-001, REL-002). Uma venda entra no dia da
 * conclusão (mesa: conta fechada; os outros: pedido concluído) pelo valor que tinha ali; o
 * cancelamento depois disso entra como ajuste negativo no dia em que aconteceu.
 */

export type Turno = 'almoco' | 'noite' | 'fora';

export interface Venda {
  pedidoId: string;
  numero: number;
  canal: Canal;
  concluidaEm: Date;
  turno: Turno;
  /** Produtos líquidos + taxa de entrega cobrada, no momento da conclusão. */
  valor: number;
  itens: Array<{ descricao: string; quantidade: number; total: number; produtoId: string | null; variacoes: string[] }>;
  /** REL-007: para a lista de vendas do relatório. */
  comandaId: string | null;
  mesa: number | null;
  criadoEm: Date;
  cliente: string | null;
  criadoPor: string | null;
  etapa: string;
  /** Parte do desconto da conta neste pedido, e a taxa de entrega cobrada. */
  desconto: number;
  entrega: number;
}

export interface AjusteVenda {
  pedidoId: string;
  canal: Canal;
  em: Date;
  turno: Turno;
  valor: number;
}

/** Início do dia local (AAAA-MM-DD) em São Paulo, que não tem horário de verão desde 2019. */
export const inicioDoDia = (data: string) => new Date(`${data}T00:00:00-03:00`);
export const somarDias = (data: string, dias: number) => new Date(Date.parse(`${data}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** REL-002: turno pelo horário do pedido, pelos turnos configurados (almoço e noite). */
export function turnoDoHorario(h: Horarios, instante: Date): Turno {
  const m = minutos(horaLocal(instante).hora.slice(0, 5));
  for (const t of h.turnos) {
    if (t.id !== 'almoco' && t.id !== 'noite') continue;
    const ini = minutos(t.inicio);
    const fim = minutos(t.fim);
    const dentro = fim > ini ? m >= ini && m < fim : m >= ini || m < fim;
    if (dentro) return t.id;
  }
  return 'fora';
}

export async function vendasEntre(db: Kysely<Database>, inicio: Date, fim: Date): Promise<{ vendas: Venda[]; ajustes: AjusteVenda[] }> {
  const h = await horarios(db);
  const pedidos = await db
    .selectFrom('pedido as p')
    .leftJoin('comanda as c', 'c.id', 'p.comanda_id')
    .select([
      'p.id',
      'p.numero',
      'p.canal',
      'p.etapa',
      'p.criado_em',
      'p.taxa_entrega_centavos',
      'p.taxa_nova_tentativa_centavos',
      'p.comanda_id',
      'p.mesa',
      'p.cliente_nome',
      'p.criado_por',
      sql<DescontoDaConta['tipo'] | null>`coalesce(c.desconto_tipo, p.desconto_tipo)`.as('desconto_tipo'),
      sql<number | null>`coalesce(c.desconto_valor, p.desconto_valor)`.as('desconto_valor'),
      sql<Date>`case when p.comanda_id is not null then c.fechada_em else p.concluido_em end`.as('conclusao')])
    .where(sql<boolean>`(case when p.comanda_id is not null then c.fechada_em else p.concluido_em end) >= ${inicio}`)
    .where(sql<boolean>`(case when p.comanda_id is not null then c.fechada_em else p.concluido_em end) < ${fim}`)
    .where('p.etapa', '<>', 'recusado')
    .execute();
  const ids = pedidos.map((p) => p.id);
  const [itens, todosAjustes] = await Promise.all([
    ids.length ? db.selectFrom('pedido_item').select(['pedido_id', 'descricao', 'quantidade', 'quantidade_cancelada', 'unitario_centavos', 'desconto_centavos', 'produto_id', 'variacoes']).where('pedido_id', 'in', ids).orderBy('ordem').execute() : [],
    ids.length ? db.selectFrom('faturamento_ajuste').select(['pedido_id', 'valor_centavos']).where('pedido_id', 'in', ids).execute() : [],
  ]);
  const liquido = (i: (typeof itens)[number]) => (i.quantidade - i.quantidade_cancelada) * (i.unitario_centavos - i.desconto_centavos);
  const produtosDe = new Map(pedidos.map((p) => [p.id, itens.filter((i) => i.pedido_id === p.id).reduce((t, i) => t + liquido(i), 0)]));
  // PRC-005 (d): o desconto da conta repartido entre os pedidos dela, na proporção dos produtos.
  const parteDoDesconto = new Map<string, number>();
  const contas = new Map<string, typeof pedidos>();
  for (const p of pedidos) contas.set(p.comanda_id ?? p.id, [...(contas.get(p.comanda_id ?? p.id) ?? []), p]);
  for (const grupo of contas.values()) {
    const p0 = grupo[0];
    if (!p0?.desconto_tipo || !p0.desconto_valor) continue;
    const pesos = grupo.map((p) => produtosDe.get(p.id) ?? 0);
    const partes = repartir(valorDoDesconto(pesos.reduce((t, x) => t + x, 0), { tipo: p0.desconto_tipo, valor: p0.desconto_valor }), pesos);
    grupo.forEach((p, i) => parteDoDesconto.set(p.id, partes[i] ?? 0));
  }
  const vendas: Venda[] = pedidos.map((p) => {
    const meus = itens.filter((i) => i.pedido_id === p.id);
    const vivos = meus.filter((i) => i.quantidade > i.quantidade_cancelada);
    const parte = parteDoDesconto.get(p.id) ?? 0;
    const doItem = repartir(parte, vivos.map(liquido));
    const entrega = p.etapa === 'cancelado' ? 0 : p.taxa_entrega_centavos + p.taxa_nova_tentativa_centavos;
    const atual = (produtosDe.get(p.id) ?? 0) - parte + entrega;
    const cancelado = -todosAjustes.filter((a) => a.pedido_id === p.id).reduce((t, a) => t + a.valor_centavos, 0);
    return {
      pedidoId: p.id,
      numero: p.numero,
      canal: p.canal,
      concluidaEm: p.conclusao,
      turno: turnoDoHorario(h, p.criado_em),
      valor: atual + cancelado,
      // Produtos mais vendidos: o que ficou na venda (cancelamentos depois da conclusão saem daqui).
      itens: vivos.map((i, n) => ({ descricao: i.descricao, quantidade: i.quantidade - i.quantidade_cancelada, total: liquido(i) - (doItem[n] ?? 0), produtoId: i.produto_id, variacoes: i.variacoes })),
      comandaId: p.comanda_id,
      mesa: p.mesa,
      criadoEm: p.criado_em,
      cliente: p.cliente_nome,
      criadoPor: p.criado_por,
      etapa: p.etapa,
      desconto: parte,
      entrega,
    };
  });
  const ajustes = await db
    .selectFrom('faturamento_ajuste as a')
    .innerJoin('pedido as p', 'p.id', 'a.pedido_id')
    .select(['a.pedido_id', 'a.valor_centavos', 'a.ocorrido_em', 'p.canal', 'p.criado_em'])
    .where('a.ocorrido_em', '>=', inicio)
    .where('a.ocorrido_em', '<', fim)
    .execute();
  return {
    vendas,
    ajustes: ajustes.map((a) => ({ pedidoId: a.pedido_id, canal: a.canal, em: a.ocorrido_em, turno: turnoDoHorario(h, a.criado_em), valor: a.valor_centavos })),
  };
}

export interface ResumoVendas {
  faturamento: number;
  pedidos: number;
  turnos: Record<Turno, { valor: number; pedidos: number }>;
  canais: { mesa: number; balcao: number; delivery: number };
  pedidosPorCanal: { mesa: number; balcao: number; delivery: number };
}

const grupoDoCanal = (c: Canal): keyof ResumoVendas['canais'] => (c === 'salao' ? 'mesa' : c === 'delivery' ? 'delivery' : 'balcao');

export function resumir(vendas: Venda[], ajustes: AjusteVenda[]): ResumoVendas {
  const r: ResumoVendas = {
    faturamento: 0,
    pedidos: vendas.filter((v) => v.valor > 0).length,
    turnos: { almoco: { valor: 0, pedidos: 0 }, noite: { valor: 0, pedidos: 0 }, fora: { valor: 0, pedidos: 0 } },
    canais: { mesa: 0, balcao: 0, delivery: 0 },
    pedidosPorCanal: { mesa: 0, balcao: 0, delivery: 0 },
  };
  for (const v of vendas) {
    r.faturamento += v.valor;
    r.turnos[v.turno].valor += v.valor;
    if (v.valor > 0) r.turnos[v.turno].pedidos += 1;
    r.canais[grupoDoCanal(v.canal)] += v.valor;
    if (v.valor > 0) r.pedidosPorCanal[grupoDoCanal(v.canal)] += 1;
  }
  for (const a of ajustes) {
    r.faturamento += a.valor;
    r.turnos[a.turno].valor += a.valor;
    r.canais[grupoDoCanal(a.canal)] += a.valor;
  }
  return r;
}

/** FIN-058: recebimentos pela confirmação de cada pagamento (desfeitos se anulam), mais o fiado recebido. */
export async function recebimentosEntre(db: Kysely<Database>, inicio: Date, fim: Date): Promise<Array<{ meio: string; valor: number }>> {
  const pags = await db
    .selectFrom('pagamento')
    .select(['meio', sql<number>`sum(valor_centavos)::int`.as('valor')])
    .where('ocorrido_em', '>=', inicio)
    .where('ocorrido_em', '<', fim)
    .groupBy('meio')
    .execute();
  const fiado = await db
    .selectFrom('conta_receber_recebimento')
    .select(sql<number>`coalesce(sum(valor_centavos), 0)::int`.as('valor'))
    .where('recebido_em', '>=', inicio)
    .where('recebido_em', '<', fim)
    .executeTakeFirstOrThrow();
  const nome: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', vale: 'Vale-refeição' };
  return [...pags.filter((p) => p.valor !== 0).map((p) => ({ meio: nome[p.meio] ?? p.meio, valor: p.valor })), ...(fiado.valor ? [{ meio: 'Fiado recebido', valor: fiado.valor }] : [])].sort((a, b) => b.valor - a.valor);
}

export function maisVendidos(vendas: Venda[], limite = 10): Array<{ descricao: string; quantidade: number; total: number }> {
  const m = new Map<string, { quantidade: number; total: number }>();
  for (const v of vendas) for (const i of v.itens) {
    const x = m.get(i.descricao) ?? { quantidade: 0, total: 0 };
    x.quantidade += i.quantidade;
    x.total += i.total;
    m.set(i.descricao, x);
  }
  return [...m.entries()].map(([descricao, x]) => ({ descricao, ...x })).sort((a, b) => b.total - a.total).slice(0, limite);
}
