import { sql, type Kysely } from 'kysely';

/**
 * MES-002 (decisão do proprietário de 08/12/2026): o garçom marca que a mesa pediu a conta. A mesa
 * fica amarela no mapa até chegar pedido novo ou a conta fechar, e a pré-conta sai na Celark do caixa.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('comanda').addColumn('conta_pedida_em', 'timestamptz').addColumn('conta_pedida_por', 'uuid', (col) => col.references('pessoa.id')).execute();
  await sql`alter table impressao drop constraint impressao_tipo_check`.execute(db);
  await sql`alter table impressao add constraint impressao_tipo_check check (tipo in ('novo', 'acrescimo', 'cancelamento', 'mudanca_mesa', 'alteracao', 'pre_conta'))`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from impressao where tipo = 'pre_conta'`.execute(db);
  await sql`alter table impressao drop constraint impressao_tipo_check`.execute(db);
  await sql`alter table impressao add constraint impressao_tipo_check check (tipo in ('novo', 'acrescimo', 'cancelamento', 'mudanca_mesa', 'alteracao'))`.execute(db);
  await db.schema.alterTable('comanda').dropColumn('conta_pedida_por').dropColumn('conta_pedida_em').execute();
}
