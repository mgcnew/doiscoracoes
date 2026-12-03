import type { Kysely } from 'kysely';

/** Banco da conta financeira, para o selo com sigla e cor nas telas. Opcional; só aparência. */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('conta_financeira').addColumn('banco', 'text').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('conta_financeira').dropColumn('banco').execute();
}
