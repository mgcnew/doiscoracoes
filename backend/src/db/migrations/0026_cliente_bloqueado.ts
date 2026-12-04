import type { Kysely } from 'kysely';

/** CLI-003 (decisões do proprietário de 04/12/2026): cliente bloqueado não faz pedido novo. */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable('cliente')
    .addColumn('bloqueado_em', 'timestamptz')
    .addColumn('bloqueado_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('bloqueio_motivo', 'text')
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('cliente').dropColumn('bloqueio_motivo').dropColumn('bloqueado_por').dropColumn('bloqueado_em').execute();
}
