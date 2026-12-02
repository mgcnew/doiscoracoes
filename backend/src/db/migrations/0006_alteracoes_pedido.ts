import { sql, type Kysely } from 'kysely';

/** Cancelamento (FIN-001, FIN-036, C-Q03), alteração (FIN-037, FIN-038) e transferência (D-10). */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table pedido drop constraint pedido_etapa_check`.execute(db);
  await sql`alter table pedido add constraint pedido_etapa_check check (etapa in ('aguardando', 'preparo', 'pronto', 'entrega', 'concluido', 'recusado', 'cancelado'))`.execute(db);
  await db.schema
    .alterTable('pedido')
    .addColumn('motivo_cancelamento', 'text')
    // FIN-038: alteração depois de pronto ou despachado fica destacada para quem está com o pedido.
    .addColumn('alterado_em', 'timestamptz')
    .execute();
  // C-Q03: cancelar parte de um item não apaga a linha; conta quantas unidades saíram.
  await db.schema
    .alterTable('pedido_item')
    .addColumn('quantidade_cancelada', 'integer', (col) => col.notNull().defaultTo(0))
    .execute();
  await sql`alter table pedido_item add constraint pedido_item_cancelada check (quantidade_cancelada >= 0 and quantidade_cancelada <= quantidade)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('pedido_item').dropColumn('quantidade_cancelada').execute();
  await db.schema.alterTable('pedido').dropColumn('motivo_cancelamento').dropColumn('alterado_em').execute();
  await sql`alter table pedido drop constraint pedido_etapa_check`.execute(db);
  await sql`alter table pedido add constraint pedido_etapa_check check (etapa in ('aguardando', 'preparo', 'pronto', 'entrega', 'concluido', 'recusado'))`.execute(db);
}
