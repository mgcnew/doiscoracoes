import type { Kysely } from 'kysely';

/**
 * INT-002 (decisão de 15/12/2026): mensagens variadas. Guarda qual versão saiu (para não repetir a
 * mesma com o mesmo cliente) e o texto enviado, que fica no histórico do pedido.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('notificacao').addColumn('modelo', 'text').addColumn('texto', 'text').execute();
  await db.schema.alterTable('whatsapp_saudacao').addColumn('modelo', 'text').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('whatsapp_saudacao').dropColumn('modelo').execute();
  await db.schema.alterTable('notificacao').dropColumn('modelo').dropColumn('texto').execute();
}
