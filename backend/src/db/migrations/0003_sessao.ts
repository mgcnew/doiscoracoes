import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable('pessoa')
    .addColumn('pin_hash', 'text')
    // PIN gerado pelo sistema ou redefinido: precisa ser trocado no próximo acesso (D-11).
    .addColumn('pin_provisorio', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('tentativas_falhas', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('bloqueado_ate', 'timestamptz')
    .execute();

  await db.schema
    .createTable('sessao')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    // Só o hash do token fica no banco; o token em si só existe no aparelho.
    .addColumn('token_hash', 'text', (col) => col.notNull().unique())
    .addColumn('pessoa_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('criada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('expira_em', 'timestamptz', (col) => col.notNull())
    .addColumn('encerrada_em', 'timestamptz')
    .execute();

  await db.schema.createIndex('sessao_pessoa_idx').on('sessao').column('pessoa_id').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('sessao').execute();
  await db.schema
    .alterTable('pessoa')
    .dropColumn('pin_hash')
    .dropColumn('pin_provisorio')
    .dropColumn('tentativas_falhas')
    .dropColumn('bloqueado_ate')
    .execute();
}
