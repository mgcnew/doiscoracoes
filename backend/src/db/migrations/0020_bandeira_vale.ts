import { sql, type Kysely } from 'kysely';

/**
 * C-Q02 (b), FIN-066: cada bandeira de vale usada é um meio configurável, com taxa e prazo próprios.
 * O pagamento em vale guarda a bandeira; a lista das aceitas é parâmetro (decisão de 03/12/2026:
 * Alelo, Pluxee, Ticket e VR; vazia, o vale fica sem bandeira).
 * Também o tempo para destacar pedido atrasado na cozinha, que era fixo (12 min).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('pagamento').addColumn('bandeira', 'text').execute();
  await sql`insert into parametro (chave, valor) values ('vale_bandeiras', '["Alelo", "Pluxee", "Ticket", "VR"]'), ('cozinha_atraso_minutos', '12') on conflict (chave) do nothing`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from parametro where chave in ('vale_bandeiras', 'cozinha_atraso_minutos')`.execute(db);
  await db.schema.alterTable('pagamento').dropColumn('bandeira').execute();
}
