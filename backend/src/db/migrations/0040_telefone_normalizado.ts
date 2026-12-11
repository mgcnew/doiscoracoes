import { sql, type Kysely } from 'kysely';

/**
 * CLI-006 (decisão do proprietário de 11/12/2026): os telefones já cadastrados passam ao mesmo
 * formato que o sistema usa para achar o cliente, sem +55, sem o 0 da frente e com o 9 no
 * celular antigo. Os pedidos guardam o telefone como foi digitado e não mudam.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`update cliente set telefone = substr(telefone, 3) where length(telefone) in (12, 13) and telefone like '55%'`.execute(db);
  await sql`update cliente set telefone = substr(telefone, 2) where length(telefone) in (11, 12) and telefone like '0%'`.execute(db);
  await sql`update cliente set telefone = left(telefone, 2) || '9' || substr(telefone, 3) where length(telefone) = 10 and substr(telefone, 3, 1) in ('6', '7', '8', '9')`.execute(db);
}

export async function down(): Promise<void> {
  // O formato antigo não volta: os números continuam os mesmos.
}
