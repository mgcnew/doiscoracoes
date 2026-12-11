import { sql, type Kysely } from 'kysely';

/** LOG-001: a aba Logs pagina por data e filtra por quem fez; os índices deixam a busca leve. */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`create index auditoria_ocorrido_idx on auditoria (ocorrido_em desc, id desc)`.execute(db);
  await sql`create index auditoria_autor_idx on auditoria (autor_id, ocorrido_em desc)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop index auditoria_autor_idx`.execute(db);
  await sql`drop index auditoria_ocorrido_idx`.execute(db);
}
