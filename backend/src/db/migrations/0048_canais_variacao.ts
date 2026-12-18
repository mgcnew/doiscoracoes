import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>) {
  await sql`alter table variacao add column canais_venda text[] not null
    default array['salao','balcao','retirada','delivery','cardapio']
    check (cardinality(canais_venda) between 1 and 5 and canais_venda <@ array['salao','balcao','retirada','delivery','cardapio'])`.execute(db);
}
export async function down(db: Kysely<unknown>) {
  await sql`alter table variacao drop column canais_venda`.execute(db);
}
