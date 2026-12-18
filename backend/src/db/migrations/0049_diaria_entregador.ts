import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>) {
  await sql`alter table funcionario_ficha drop constraint funcionario_ficha_periodicidade_check,
    add constraint funcionario_ficha_periodicidade_check check (periodicidade in ('mensal','quinzenal','semanal','diario'))`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  await sql`alter table funcionario_ficha drop constraint funcionario_ficha_periodicidade_check,
    add constraint funcionario_ficha_periodicidade_check check (periodicidade in ('mensal','quinzenal','semanal'))`.execute(db);
}
