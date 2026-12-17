import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>) {
  await sql`alter table produto add column dias_venda smallint[] not null
    default array[0,1,2,3,4,5,6]::smallint[]
    check (cardinality(dias_venda) between 1 and 7 and dias_venda <@ array[0,1,2,3,4,5,6]::smallint[])`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  await sql`alter table produto drop column dias_venda`.execute(db);
}
