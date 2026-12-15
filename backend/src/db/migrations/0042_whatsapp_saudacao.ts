import type { Kysely } from 'kysely';

/**
 * INT-002 (decisão de 15/12/2026): quem escreve no WhatsApp do restaurante recebe a saudação com o
 * link no máximo uma vez a cada 12 horas. Guarda só o contato e quando foi a última conversa.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('whatsapp_saudacao')
    .addColumn('contato', 'text', (col) => col.primaryKey())
    .addColumn('respondida_em', 'timestamptz', (col) => col.notNull())
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('whatsapp_saudacao').execute();
}
