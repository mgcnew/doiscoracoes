import { sql, type Kysely } from 'kysely';

/**
 * PED-002 (decisões do proprietário de 04/12/2026): mudanças no pedido depois de lançado. A cozinha
 * recebe impressa uma comanda de alteração (observação de item trocada, pedido que virou delivery
 * ou deixou de ser).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table impressao drop constraint impressao_tipo_check`.execute(db);
  await sql`alter table impressao add constraint impressao_tipo_check check (tipo in ('novo', 'acrescimo', 'cancelamento', 'mudanca_mesa', 'alteracao'))`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from impressao where tipo = 'alteracao'`.execute(db);
  await sql`alter table impressao drop constraint impressao_tipo_check`.execute(db);
  await sql`alter table impressao add constraint impressao_tipo_check check (tipo in ('novo', 'acrescimo', 'cancelamento', 'mudanca_mesa'))`.execute(db);
}
