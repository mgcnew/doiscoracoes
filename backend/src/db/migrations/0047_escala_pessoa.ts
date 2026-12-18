import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>) {
  await sql`alter table pessoa add column escala jsonb`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  await sql`alter table pessoa drop column escala`.execute(db);
}
