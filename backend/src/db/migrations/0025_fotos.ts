import type { Kysely } from 'kysely';

/** FOT-001 (decisões do proprietário de 04/12/2026): foto da pessoa da equipe e do produto. Guarda só o nome do arquivo. */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('pessoa').addColumn('foto', 'text').execute();
  await db.schema.alterTable('produto').addColumn('foto', 'text').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('produto').dropColumn('foto').execute();
  await db.schema.alterTable('pessoa').dropColumn('foto').execute();
}
