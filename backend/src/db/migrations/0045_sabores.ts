import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>) {
  await sql`alter table variacao add column sabor text not null default '', add column disponivel boolean not null default true`.execute(db);
  await sql`drop index variacao_produto_tamanho_uk`.execute(db);
  await sql`create unique index variacao_produto_tamanho_uk on variacao (produto_id, coalesce(tamanho_id, '00000000-0000-0000-0000-000000000000'), lower(sabor))`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  await sql`alter table variacao drop column sabor, drop column disponivel`.execute(db);
  await sql`create unique index variacao_produto_tamanho_uk on variacao (produto_id, coalesce(tamanho_id, '00000000-0000-0000-0000-000000000000'))`.execute(db);
}
