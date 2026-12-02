import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('auditoria')
    .addColumn('id', 'bigint', (col) => col.primaryKey().generatedAlwaysAsIdentity())
    .addColumn('ocorrido_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('autor_id', 'text')
    .addColumn('autorizador_id', 'text')
    .addColumn('acao', 'text', (col) => col.notNull())
    .addColumn('entidade', 'text', (col) => col.notNull())
    .addColumn('entidade_id', 'text')
    .addColumn('motivo', 'text')
    .addColumn('antes', 'jsonb')
    .addColumn('depois', 'jsonb')
    .addColumn('request_id', 'text')
    .execute();

  await db.schema
    .createIndex('auditoria_entidade_idx')
    .on('auditoria')
    .columns(['entidade', 'entidade_id', 'ocorrido_em'])
    .execute();

  // Invariante 9: histórico não é sobrescrito. Nem a própria API consegue alterar ou apagar.
  await sql`
    create function auditoria_somente_insercao() returns trigger language plpgsql as $$
    begin
      raise exception 'auditoria só aceita inserção (%)', tg_op using errcode = 'P0001';
    end
    $$
  `.execute(db);
  await sql`
    create trigger auditoria_somente_insercao
    before update or delete or truncate on auditoria
    for each statement execute function auditoria_somente_insercao()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('auditoria').execute();
  await sql`drop function auditoria_somente_insercao()`.execute(db);
}
