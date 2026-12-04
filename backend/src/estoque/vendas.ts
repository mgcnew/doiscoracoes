import { sql, type Kysely } from 'kysely';
import { registrarAuditoria } from '../auditoria.ts';
import type { Database, EtapaPedido } from '../db/schema.ts';
import { ErroDeRegra } from '../erros.ts';

/** Etapas em que a venda já saiu do estoque (decisão de 03/12/2026: baixa ao ir para preparo). */
const BAIXADAS: EtapaPedido[] = ['preparo', 'pronto', 'entrega', 'concluido'];

const unidades = (mil: number) => (mil / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

/**
 * Deixa o estoque e o débito de consumo do pedido de acordo com o que ele é agora (C-12, C-Q14).
 * Cada item de um produto controlado e ligado a um item de estoque baixa N unidades por unidade
 * vendida; cancelar, recusar ou voltar a aguardar devolve. Grava só a diferença, ligada ao item do
 * pedido, então pode ser chamada depois de qualquer mudança. Venda interna sem saldo segue, com
 * aviso na linha do tempo e auditoria (C-Q11).
 */
export async function sincronizarPedido(trx: Kysely<Database>, pedidoId: string, autorId: string | null): Promise<void> {
  const p = await trx.selectFrom('pedido').select(['numero', 'etapa', 'consumo_funcionario_id', 'criado_por']).where('id', '=', pedidoId).executeTakeFirstOrThrow();
  const vale = BAIXADAS.includes(p.etapa);
  const itens = await trx
    .selectFrom('pedido_item as i')
    .leftJoin('produto as pr', 'pr.id', 'i.produto_id')
    .select(['i.id', 'i.quantidade', 'i.quantidade_cancelada', 'i.unitario_centavos', 'i.desconto_centavos', 'pr.controla_estoque', 'pr.estoque_item_id', 'pr.estoque_quantidade_mil'])
    .where('i.pedido_id', '=', pedidoId)
    .execute();

  const alvo = new Map<string, { pedidoItem: string; item: string; mil: number }>();
  for (const i of itens) {
    if (!i.controla_estoque || !i.estoque_item_id) continue;
    const mil = vale ? -(i.quantidade - i.quantidade_cancelada) * (i.estoque_quantidade_mil ?? 1000) : 0;
    alvo.set(`${i.id}|${i.estoque_item_id}`, { pedidoItem: i.id, item: i.estoque_item_id, mil });
  }
  const ids = itens.map((i) => i.id);
  const feitos = ids.length
    ? await trx
        .selectFrom('movimento_estoque')
        .select(['pedido_item_id', 'item_id', sql<number>`sum(quantidade_mil)::int`.as('mil')])
        .where('tipo', '=', 'venda')
        .where('pedido_item_id', 'in', ids)
        .groupBy(['pedido_item_id', 'item_id'])
        .execute()
    : [];
  for (const f of feitos) {
    const k = `${f.pedido_item_id}|${f.item_id}`;
    // Ligação trocada depois da venda: o item antigo recebe de volta o que saiu.
    if (f.pedido_item_id && !alvo.has(k)) alvo.set(k, { pedidoItem: f.pedido_item_id, item: f.item_id, mil: 0 });
  }
  const diferencas = [...alvo.entries()]
    .map(([k, a]) => ({ ...a, diff: a.mil - (feitos.find((f) => `${f.pedido_item_id}|${f.item_id}` === k)?.mil ?? 0) }))
    .filter((a) => a.diff !== 0);
  if (diferencas.length) {
    // Trava os itens de estoque em ordem: duas vendas do mesmo item entram uma de cada vez.
    const itensEstoque = await trx
      .selectFrom('item_estoque')
      .select(['id', 'nome'])
      .where('id', 'in', [...new Set(diferencas.map((d) => d.item))].sort())
      .orderBy('id')
      .forUpdate()
      .execute();
    for (const d of diferencas) {
      await trx
        .insertInto('movimento_estoque')
        .values({ item_id: d.item, tipo: 'venda', quantidade_mil: d.diff, pedido_item_id: d.pedidoItem, motivo: `${d.diff < 0 ? 'Venda' : 'Devolvido'}, pedido #${p.numero}`, autor_id: autorId ?? p.criado_por })
        .execute();
    }
    for (const it of itensEstoque) {
      if (!diferencas.some((d) => d.item === it.id && d.diff < 0)) continue;
      const { s } = await trx.selectFrom('movimento_estoque').select(sql<number>`coalesce(sum(quantidade_mil), 0)::int`.as('s')).where('item_id', '=', it.id).executeTakeFirstOrThrow();
      if (s < 0) {
        await trx.insertInto('pedido_evento').values({ pedido_id: pedidoId, autor_id: autorId, evento: `Vendido sem saldo no estoque: ${it.nome} (saldo ${unidades(s)})` }).execute();
        await registrarAuditoria(trx, { autor_id: autorId, acao: 'estoque.venda_sem_saldo', entidade: 'item_estoque', entidade_id: it.id, depois: { pedido: pedidoId, saldo: s } });
      }
    }
  }

  // C-Q14: o consumo do funcionário é débito dele pelo preço do cardápio, enquanto o pedido valer.
  if (p.consumo_funcionario_id) {
    const valor = p.etapa === 'cancelado' || p.etapa === 'recusado' ? 0 : itens.reduce((t, i) => t + (i.quantidade - i.quantidade_cancelada) * (i.unitario_centavos - i.desconto_centavos), 0);
    const atual = await trx.selectFrom('adiantamento').select(['id', 'valor_centavos']).where('pedido_id', '=', pedidoId).forUpdate().executeTakeFirst();
    if (!atual && valor > 0) {
      await trx
        .insertInto('adiantamento')
        .values({ chave: `consumo-${pedidoId}`, pessoa_id: p.consumo_funcionario_id, tipo: 'consumo', valor_centavos: valor, motivo: `Consumo, pedido #${p.numero}`, origem: null, conta_id: null, movimento_caixa_id: null, autor_id: autorId ?? p.criado_por ?? p.consumo_funcionario_id, pedido_id: pedidoId })
        .execute();
    } else if (atual && valor === 0) {
      await trx.deleteFrom('adiantamento').where('id', '=', atual.id).execute();
    } else if (atual && atual.valor_centavos !== valor) {
      await trx.updateTable('adiantamento').set({ valor_centavos: valor }).where('id', '=', atual.id).execute();
    }
  }
}

/** Saldo de cada item de estoque (milésimos). */
export async function saldosDeEstoque(db: Kysely<Database>, itemIds: string[]): Promise<Map<string, number>> {
  if (!itemIds.length) return new Map();
  const r = await db
    .selectFrom('movimento_estoque')
    .select(['item_id', sql<number>`coalesce(sum(quantidade_mil), 0)::int`.as('s')])
    .where('item_id', 'in', itemIds)
    .groupBy('item_id')
    .execute();
  return new Map(itemIds.map((id) => [id, r.find((x) => x.item_id === id)?.s ?? 0]));
}

/**
 * C-Q11 (proteção ligada por padrão, decisão de 03/12/2026): no cardápio público, o produto
 * controlado sem saldo para uma unidade não aparece e não pode ser pedido. A equipe continua
 * vendendo com aviso. Devolve os produtos bloqueados agora.
 */
export async function produtosSemSaldo(db: Kysely<Database>): Promise<Set<string>> {
  const ligada = await db.selectFrom('parametro').select('valor').where('chave', '=', 'estoque_protecao_cardapio').executeTakeFirst();
  if (ligada && ligada.valor === false) return new Set();
  const produtos = await db
    .selectFrom('produto')
    .select(['id', 'estoque_item_id', 'estoque_quantidade_mil'])
    .where('controla_estoque', '=', true)
    .where('estoque_item_id', 'is not', null)
    .where('ativo', '=', true)
    .execute();
  const ligados = produtos.flatMap((p) => (p.estoque_item_id ? [{ ...p, item: p.estoque_item_id }] : []));
  const saldos = await saldosDeEstoque(db, [...new Set(ligados.map((p) => p.item))]);
  return new Set(ligados.filter((p) => (saldos.get(p.item) ?? 0) < p.estoque_quantidade_mil).map((p) => p.id));
}

/**
 * Antes de aceitar o pedido do cardápio, com os itens de estoque travados: cada item controlado
 * precisa de saldo para tudo o que foi pedido (concorrência: dois clientes pela última unidade).
 */
export async function conferirSaldoDoCardapio(trx: Kysely<Database>, itens: Array<{ produtoId: string | null; quantidade: number }>): Promise<void> {
  const ligada = await trx.selectFrom('parametro').select('valor').where('chave', '=', 'estoque_protecao_cardapio').executeTakeFirst();
  if (ligada && ligada.valor === false) return;
  const ids = [...new Set(itens.map((i) => i.produtoId).filter((x): x is string => !!x))];
  if (!ids.length) return;
  const produtos = await trx
    .selectFrom('produto')
    .select(['id', 'nome', 'estoque_item_id', 'estoque_quantidade_mil'])
    .where('id', 'in', ids)
    .where('controla_estoque', '=', true)
    .where('estoque_item_id', 'is not', null)
    .execute();
  const ligados = produtos.flatMap((p) => (p.estoque_item_id ? [{ ...p, item: p.estoque_item_id }] : []));
  if (!ligados.length) return;
  const itensEstoque = [...new Set(ligados.map((p) => p.item))].sort();
  await trx.selectFrom('item_estoque').select('id').where('id', 'in', itensEstoque).orderBy('id').forUpdate().execute();
  const saldos = await saldosDeEstoque(trx, itensEstoque);
  const precisa = new Map<string, number>();
  for (const i of itens) {
    const p = ligados.find((x) => x.id === i.produtoId);
    if (p) precisa.set(p.item, (precisa.get(p.item) ?? 0) + i.quantidade * p.estoque_quantidade_mil);
  }
  for (const [item, mil] of precisa) {
    if ((saldos.get(item) ?? 0) < mil) {
      const nomes = ligados.filter((p) => p.item === item).map((p) => p.nome).join(', ');
      throw new ErroDeRegra('sem_estoque', `${nomes}: não temos o suficiente agora. Tire do pedido ou diminua a quantidade.`, 409);
    }
  }
}
