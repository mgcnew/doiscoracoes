import { sql, type Kysely } from 'kysely';

/**
 * Comida por peso (decisões do proprietário de 04/12/2026): o produto "por peso" tem um preço por
 * quilo (a variação sem tamanho) e o item do pedido guarda o peso em gramas, digitado por quem
 * pesou. O valor é peso × preço do quilo, arredondado ao centavo. Não vai para a cozinha.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table produto drop constraint produto_tipo_check`.execute(db);
  await sql`alter table produto add constraint produto_tipo_check check (tipo in ('pizza', 'item', 'peso'))`.execute(db);
  await db.schema
    .alterTable('pedido_item')
    .addColumn('peso_gramas', 'integer', (col) => col.check(sql`peso_gramas is null or peso_gramas > 0`))
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('pedido_item').dropColumn('peso_gramas').execute();
  await sql`update produto set tipo = 'item' where tipo = 'peso'`.execute(db);
  await sql`alter table produto drop constraint produto_tipo_check`.execute(db);
  await sql`alter table produto add constraint produto_tipo_check check (tipo in ('pizza', 'item'))`.execute(db);
}
