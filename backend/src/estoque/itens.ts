import { sql, type Kysely } from 'kysely';
import { temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { CategoriaEstoque, Database } from '../db/schema.ts';
import { semPermissao } from '../erros.ts';

/** Bebida pelo nome da categoria do cardápio; o resto entra como "outro". */
const categoriaDoCardapio = (nome: string | null | undefined): CategoriaEstoque => (/bebida/i.test(nome ?? '') ? 'bebida' : 'outro');

/**
 * EST-002: o item de estoque com o nome do produto (sem diferença de maiúscula); se não existe,
 * cria, contado em unidades. Assim o produto entra no estoque sem passar pela tela de Estoque.
 */
export async function itemDoProduto(trx: Kysely<Database>, autorId: string, nome: string, categoriaCardapio: string | null | undefined): Promise<string> {
  const existe = await trx.selectFrom('item_estoque').select('id').where(sql<boolean>`lower(nome) = lower(${nome})`).where('ativo', '=', true).executeTakeFirst();
  if (existe) return existe.id;
  const categoria = categoriaDoCardapio(categoriaCardapio);
  const { id } = await trx.insertInto('item_estoque').values({ nome, categoria, unidade: 'un', criado_por: autorId }).returning('id').executeTakeFirstOrThrow();
  await registrarAuditoria(trx, { autor_id: autorId, acao: 'estoque.criar_item', entidade: 'item_estoque', entidade_id: id, motivo: 'Criado pelo produto do cardápio', depois: { nome, categoria, unidade: 'un' } });
  return id;
}

/** EST-002 (b): produtos vendidos por unidade ainda sem controle no estoque (pizza e peso ficam de fora). */
export async function produtosSemControle(db: Kysely<Database>) {
  return db
    .selectFrom('produto as p')
    .innerJoin('categoria as c', 'c.id', 'p.categoria_id')
    .select(['p.id', 'p.nome', 'c.nome as categoria'])
    .where('p.ativo', '=', true)
    .where('p.tipo', '=', 'item')
    .where((eb) => eb.or([eb('p.controla_estoque', '=', false), eb('p.estoque_item_id', 'is', null)]))
    .orderBy('c.ordem')
    .orderBy('p.nome')
    .execute();
}

/** EST-002 (b): liga vários produtos ao estoque de uma vez, cada um com o seu item (1 un por venda). */
export async function controlarNoEstoque(db: Db, ator: Ator, produtoIds: string[]): Promise<{ ligados: number }> {
  if (!(temAcessoTotal(ator.perfil) || ator.perfil === 'gerente')) throw semPermissao('Só proprietários e gerentes mexem em compras e estoque');
  return db.transaction().execute(async (trx) => {
    const produtos = await trx
      .selectFrom('produto as p')
      .innerJoin('categoria as c', 'c.id', 'p.categoria_id')
      .select(['p.id', 'p.nome', 'p.tipo', 'p.controla_estoque', 'p.estoque_item_id', 'c.nome as categoria'])
      .where('p.id', 'in', produtoIds.length ? produtoIds : ['00000000-0000-0000-0000-000000000000'])
      .where('p.ativo', '=', true)
      .execute();
    let ligados = 0;
    for (const p of produtos) {
      if (p.tipo !== 'item' || (p.controla_estoque && p.estoque_item_id)) continue;
      const item = await itemDoProduto(trx, ator.id, p.nome, p.categoria);
      await trx.updateTable('produto').set({ controla_estoque: true, estoque_item_id: item, estoque_quantidade_mil: 1000, atualizado_em: new Date() }).where('id', '=', p.id).execute();
      await registrarAuditoria(trx, { autor_id: ator.id, acao: 'produto.controlar_estoque', entidade: 'produto', entidade_id: p.id, antes: { controlaEstoque: p.controla_estoque }, depois: { controlaEstoque: true, item } });
      ligados++;
    }
    return { ligados };
  });
}
