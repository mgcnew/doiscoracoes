import { sql, type Kysely } from 'kysely';

/**
 * CAR-006: número da pizza no cardápio (01 a 65), único entre os produtos ativos; borda padrão
 * que já vem marcada (Catupiry nas salgadas) e a ordem das bordas como foram cadastradas.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable('produto')
    .addColumn('numero', 'integer', (col) => col.check(sql`numero between 1 and 999`))
    .execute();
  await sql`create unique index produto_numero_ativo on produto (numero) where ativo and numero is not null`.execute(db);
  await db.schema
    .alterTable('complemento')
    .addColumn('padrao', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('ordem', 'integer', (col) => col.notNull().defaultTo(0))
    .execute();
  await sql`alter table complemento add constraint complemento_padrao_borda check (not padrao or tipo = 'borda')`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table complemento drop constraint complemento_padrao_borda`.execute(db);
  await db.schema.alterTable('complemento').dropColumn('padrao').dropColumn('ordem').execute();
  await sql`drop index produto_numero_ativo`.execute(db);
  await db.schema.alterTable('produto').dropColumn('numero').execute();
}
