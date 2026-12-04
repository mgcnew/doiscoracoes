import { sql, type Kysely } from 'kysely';

/**
 * Estoque ligado à venda (decisões do proprietário de 03/12/2026):
 * - C-12, C-Q11: o produto do cardápio controlado baixa N unidades de um item de estoque quando o
 *   pedido vai para preparo; cancelar devolve. O cardápio público esconde o produto sem saldo
 *   quando a proteção está ligada (ligada por padrão).
 * - FIN-024: uma data de validade de referência por item, com aviso 3 dias antes, sem bloqueio.
 * - C-Q14: consumo de funcionário é um pedido de balcão para ele; vira débito no saldo da FIN-011.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable('produto')
    .addColumn('estoque_item_id', 'uuid', (col) => col.references('item_estoque.id'))
    .addColumn('estoque_quantidade_mil', 'integer', (col) => col.notNull().defaultTo(1000).check(sql`estoque_quantidade_mil > 0`))
    .execute();
  await db.schema.alterTable('pedido_item').addColumn('produto_id', 'uuid', (col) => col.references('produto.id')).execute();
  await db.schema.alterTable('item_estoque').addColumn('validade', 'date').execute();

  // A venda do cardápio com confirmação automática não tem quem lançou.
  await sql`alter table movimento_estoque alter column autor_id drop not null`.execute(db);
  await sql`alter table movimento_estoque add constraint movimento_estoque_autor check (autor_id is not null or tipo = 'venda')`.execute(db);
  await db.schema.alterTable('movimento_estoque').addColumn('pedido_item_id', 'uuid', (col) => col.references('pedido_item.id')).execute();
  await sql`alter table movimento_estoque drop constraint movimento_estoque_tipo_check`.execute(db);
  await sql`alter table movimento_estoque add constraint movimento_estoque_tipo_check check (tipo in ('entrada_compra', 'contagem', 'perda', 'ajuste', 'venda'))`.execute(db);
  await db.schema.createIndex('movimento_estoque_pedido_item_idx').on('movimento_estoque').column('pedido_item_id').execute();

  await db.schema.alterTable('pedido').addColumn('consumo_funcionario_id', 'uuid', (col) => col.references('pessoa.id')).execute();
  await db.schema.alterTable('adiantamento').addColumn('pedido_id', 'uuid', (col) => col.references('pedido.id').unique()).execute();
  await sql`alter table adiantamento drop constraint adiantamento_tipo_check`.execute(db);
  await sql`alter table adiantamento add constraint adiantamento_tipo_check check (tipo in ('adiantamento', 'acerto', 'consumo'))`.execute(db);
  await sql`alter table adiantamento drop constraint adiantamento_origem`.execute(db);
  await sql`alter table adiantamento add constraint adiantamento_origem check ((tipo in ('acerto', 'consumo') and origem is null) or (tipo = 'adiantamento' and origem is not null))`.execute(db);
  await sql`alter table adiantamento add constraint adiantamento_consumo check ((tipo = 'consumo') = (pedido_id is not null))`.execute(db);

  await sql`insert into parametro (chave, valor) values ('estoque_protecao_cardapio', 'true'), ('validade_aviso_dias', '3') on conflict (chave) do nothing`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from parametro where chave in ('estoque_protecao_cardapio', 'validade_aviso_dias')`.execute(db);
  await sql`delete from adiantamento where tipo = 'consumo'`.execute(db);
  await sql`alter table adiantamento drop constraint adiantamento_consumo`.execute(db);
  await sql`alter table adiantamento drop constraint adiantamento_origem`.execute(db);
  await sql`alter table adiantamento add constraint adiantamento_origem check ((tipo = 'acerto' and origem is null) or (tipo = 'adiantamento' and origem is not null))`.execute(db);
  await sql`alter table adiantamento drop constraint adiantamento_tipo_check`.execute(db);
  await sql`alter table adiantamento add constraint adiantamento_tipo_check check (tipo in ('adiantamento', 'acerto'))`.execute(db);
  await db.schema.alterTable('adiantamento').dropColumn('pedido_id').execute();
  await db.schema.alterTable('pedido').dropColumn('consumo_funcionario_id').execute();
  await sql`delete from movimento_estoque where tipo = 'venda'`.execute(db);
  await sql`alter table movimento_estoque drop constraint movimento_estoque_autor`.execute(db);
  await sql`alter table movimento_estoque alter column autor_id set not null`.execute(db);
  await sql`alter table movimento_estoque drop constraint movimento_estoque_tipo_check`.execute(db);
  await sql`alter table movimento_estoque add constraint movimento_estoque_tipo_check check (tipo in ('entrada_compra', 'contagem', 'perda', 'ajuste'))`.execute(db);
  await db.schema.alterTable('movimento_estoque').dropColumn('pedido_item_id').execute();
  await db.schema.alterTable('item_estoque').dropColumn('validade').execute();
  await db.schema.alterTable('pedido_item').dropColumn('produto_id').execute();
  await db.schema.alterTable('produto').dropColumn('estoque_item_id').dropColumn('estoque_quantidade_mil').execute();
}
