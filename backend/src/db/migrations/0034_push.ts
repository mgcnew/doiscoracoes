import { sql, type Kysely } from 'kysely';

/**
 * AVI-001 (g): notificações com o celular bloqueado. Cada aparelho que aceita as notificações
 * guarda aqui o endereço de entrega do navegador, ligado à pessoa que estava no sistema.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('push_inscricao')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('pessoa_id', 'uuid', (col) => col.notNull().references('pessoa.id').onDelete('cascade'))
    .addColumn('endpoint', 'text', (col) => col.notNull().unique())
    .addColumn('p256dh', 'text', (col) => col.notNull())
    .addColumn('auth', 'text', (col) => col.notNull())
    .addColumn('aparelho', 'text')
    .addColumn('criada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('ultimo_envio_em', 'timestamptz')
    .execute();
  await db.schema.createIndex('push_inscricao_pessoa_idx').on('push_inscricao').column('pessoa_id').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('push_inscricao').execute();
}
