import type { Kysely } from 'kysely';

/** CX-001 (decisões do proprietário de 05/12/2026): contagem às cegas com uma recontagem; a primeira fica guardada. */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable('turno_caixa')
    .addColumn('contagens', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('primeira_contagem_centavos', 'integer')
    .addColumn('ultima_contagem_centavos', 'integer')
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('turno_caixa').dropColumn('ultima_contagem_centavos').dropColumn('primeira_contagem_centavos').dropColumn('contagens').execute();
}
