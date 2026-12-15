import { sql, type Kysely } from 'kysely';

/**
 * INT-002 (decisão de 15/12/2026):
 * - quem responde "parar" deixa de receber mensagens automáticas (e "voltar" desfaz);
 * - registro das respostas automáticas, para o resumo do dia em Configurações.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('whatsapp_bloqueio')
    .addColumn('contato', 'text', (col) => col.primaryKey())
    // Telefone no formato do sistema; vazio quando o WhatsApp não mostrou o número.
    .addColumn('telefone', 'text')
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema.createIndex('whatsapp_bloqueio_telefone_idx').on('whatsapp_bloqueio').column('telefone').execute();

  await db.schema
    .createTable('whatsapp_resposta')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('contato', 'text', (col) => col.notNull())
    .addColumn('tipo', 'text', (col) => col.notNull())
    .addColumn('enviada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema.createIndex('whatsapp_resposta_enviada_idx').on('whatsapp_resposta').column('enviada_em').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('whatsapp_resposta').execute();
  await db.schema.dropTable('whatsapp_bloqueio').execute();
}
