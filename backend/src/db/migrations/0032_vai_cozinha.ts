import { sql, type Kysely } from 'kysely';

/**
 * PED-005 (decisão do proprietário de 08/12/2026): cada produto diz se vai para a cozinha.
 * Ligado por padrão; desligado nas bebidas. O item do pedido guarda o que valia na hora da venda,
 * para a tela da cozinha e a comanda impressa não mudarem se o produto for alterado depois.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('produto').addColumn('vai_cozinha', 'boolean', (col) => col.notNull().defaultTo(true)).execute();
  await db.schema.alterTable('pedido_item').addColumn('vai_cozinha', 'boolean', (col) => col.notNull().defaultTo(true)).execute();
  await sql`update produto p set vai_cozinha = false from categoria c where c.id = p.categoria_id and p.tipo <> 'pizza' and c.nome ilike '%bebida%'`.execute(db);
  await sql`update pedido_item i set vai_cozinha = p.vai_cozinha from produto p where p.id = i.produto_id`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('pedido_item').dropColumn('vai_cozinha').execute();
  await db.schema.alterTable('produto').dropColumn('vai_cozinha').execute();
}
