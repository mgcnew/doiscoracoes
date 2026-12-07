import { sql, type Kysely } from 'kysely';

/**
 * ENT-003 (decisões do proprietário de 07/12/2026): a taxa cobrada do cliente quando o pedido sai de
 * novo depois de uma tentativa. Fica à parte da taxa de entrega, que não passa da calculada (FIN-040),
 * e não entra na remuneração do entregador, que segue a taxa calculada.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('pedido').addColumn('taxa_nova_tentativa_centavos', 'integer', (col) => col.notNull().defaultTo(0).check(sql`taxa_nova_tentativa_centavos >= 0`)).execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('pedido').dropColumn('taxa_nova_tentativa_centavos').execute();
}
