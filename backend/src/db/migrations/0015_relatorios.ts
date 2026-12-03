import { sql, type Kysely } from 'kysely';

/**
 * Painel e relatórios (etapa 12). REL-001: o faturamento conta na conclusão (mesa: conta fechada;
 * os outros: pedido concluído) e o cancelamento depois disso reduz no dia do cancelamento.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // A conclusão fica guardada à parte: cancelar depois não apaga a data em que a venda entrou.
  await db.schema.alterTable('pedido').addColumn('concluido_em', 'timestamptz').execute();
  await sql`update pedido set concluido_em = encerrado_em where etapa = 'concluido' and comanda_id is null`.execute(db);

  await db.schema
    .createTable('faturamento_ajuste')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('pedido_id', 'uuid', (col) => col.notNull().references('pedido.id'))
    // Sempre negativo: o que saiu do faturamento por cancelamento depois da conclusão.
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos < 0`))
    .addColumn('motivo', 'text', (col) => col.notNull())
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('ocorrido_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema.createIndex('faturamento_ajuste_data_idx').on('faturamento_ajuste').column('ocorrido_em').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('faturamento_ajuste').execute();
  await db.schema.alterTable('pedido').dropColumn('concluido_em').execute();
}
