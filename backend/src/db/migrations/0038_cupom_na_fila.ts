import { sql, type Kysely } from 'kysely';

/** INT-004 (decisão do proprietário de 10/12/2026): o cupom do delivery sai sozinho na Celark ao despachar. */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table impressao drop constraint impressao_tipo_check`.execute(db);
  await sql`alter table impressao add constraint impressao_tipo_check check (tipo in ('novo', 'acrescimo', 'cancelamento', 'mudanca_mesa', 'alteracao', 'pre_conta', 'cupom'))`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from impressao where tipo = 'cupom'`.execute(db);
  await sql`alter table impressao drop constraint impressao_tipo_check`.execute(db);
  await sql`alter table impressao add constraint impressao_tipo_check check (tipo in ('novo', 'acrescimo', 'cancelamento', 'mudanca_mesa', 'alteracao', 'pre_conta'))`.execute(db);
}
