import { sql, type Kysely } from 'kysely';

/**
 * PRC-005 (decisões do proprietário de 05/12/2026): desconto na conta toda, dado no Receber
 * pagamento. Fica na comanda (mesa) ou no pedido avulso; em R$ (centavos) ou % (centésimos de ponto).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  for (const tabela of ['comanda', 'pedido']) {
    await db.schema
      .alterTable(tabela)
      .addColumn('desconto_tipo', 'text', (col) => col.check(sql`desconto_tipo in ('valor', 'percentual')`))
      .addColumn('desconto_valor', 'integer', (col) => col.check(sql`desconto_valor > 0`))
      .addColumn('desconto_motivo', 'text')
      .addColumn('desconto_por', 'uuid', (col) => col.references('pessoa.id'))
      .addColumn('desconto_em', 'timestamptz')
      .execute();
    await sql`alter table ${sql.table(tabela)} add constraint ${sql.ref(`${tabela}_desconto_completo`)} check ((desconto_tipo is null) = (desconto_valor is null) and (desconto_tipo is null) = (desconto_motivo is null))`.execute(db);
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const tabela of ['comanda', 'pedido']) {
    await sql`alter table ${sql.table(tabela)} drop constraint ${sql.ref(`${tabela}_desconto_completo`)}`.execute(db);
    await db.schema.alterTable(tabela).dropColumn('desconto_tipo').dropColumn('desconto_valor').dropColumn('desconto_motivo').dropColumn('desconto_por').dropColumn('desconto_em').execute();
  }
}
