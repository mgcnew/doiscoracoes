import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>) {
  await sql`alter table funcionario_ficha add column diaria_noite_centavos integer
    check (diaria_noite_centavos is null or (periodicidade is not distinct from 'diario' and diaria_noite_centavos > 0))`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  await sql`alter table funcionario_ficha drop column diaria_noite_centavos`.execute(db);
}
