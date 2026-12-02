import { sql, type Kysely } from 'kysely';

/**
 * Pagamentos da conta (FIN-002, FIN-051, FIN-061 a FIN-064, FIN-068) e devoluções (FIN-016).
 * A conta é a comanda da mesa ou o pedido de balcão, retirada e delivery. Pagamento confirmado
 * nunca é reescrito: corrigir é lançar a reversão vinculada (FIN-050, invariante 9).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // FIN-003 e FIN-068: percentual em centésimos de ponto (1000 = 10%), exemplo até o proprietário informar.
  await sql`insert into parametro (chave, valor) values
    ('servico_percentual_centesimos', '1000'),
    ('servico_canais', '["salao"]')
  on conflict do nothing`.execute(db);

  // O percentual fica guardado na conta ao abrir: mudar a configuração não muda conta aberta.
  // A remoção a pedido do cliente (FIN-003, FIN-063) tem autor, hora e motivo.
  for (const tabela of ['comanda', 'pedido'] as const) {
    await db.schema
      .alterTable(tabela)
      .addColumn('servico_centesimos', 'integer', (col) => col.notNull().defaultTo(0).check(sql`servico_centesimos >= 0`))
      .addColumn('servico_removido_em', 'timestamptz')
      .addColumn('servico_removido_por', 'uuid', (col) => col.references('pessoa.id'))
      .addColumn('servico_removido_motivo', 'text')
      .execute();
  }
  await sql`update comanda set servico_centesimos = 1000`.execute(db);

  await db.schema
    .createTable('pagamento')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    // FIN-051: chave gerada no aparelho; reenviar a mesma chave não cria outro pagamento.
    .addColumn('chave', 'text', (col) => col.notNull().unique())
    .addColumn('comanda_id', 'uuid', (col) => col.references('comanda.id'))
    .addColumn('pedido_id', 'uuid', (col) => col.references('pedido.id'))
    .addColumn('meio', 'text', (col) => col.notNull().check(sql`meio in ('dinheiro', 'pix', 'credito', 'debito', 'vale')`))
    // Seção 5.2: onde o dinheiro ficou. Entregador gera pendência dele (etapa 8).
    .addColumn('destino', 'text', (col) => col.notNull().check(sql`destino in ('caixa', 'conta', 'maquininha', 'entregador')`))
    .addColumn('entregador_id', 'uuid', (col) => col.references('pessoa.id'))
    // FIN-061: composição por componente; a soma é o valor. Na reversão, todos negativos.
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos <> 0`))
    .addColumn('produtos_centavos', 'integer', (col) => col.notNull())
    .addColumn('entrega_centavos', 'integer', (col) => col.notNull())
    .addColumn('servico_centavos', 'integer', (col) => col.notNull())
    .addColumn('gorjeta_centavos', 'integer', (col) => col.notNull())
    // Dinheiro: quanto o cliente entregou e o troco devolvido.
    .addColumn('recebido_centavos', 'integer')
    .addColumn('troco_centavos', 'integer', (col) => col.notNull().defaultTo(0).check(sql`troco_centavos >= 0`))
    .addColumn('turno_id', 'uuid', (col) => col.references('turno_caixa.id'))
    .addColumn('movimento_caixa_id', 'uuid', (col) => col.references('movimento_caixa.id'))
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('ocorrido_em', 'timestamptz', (col) => col.notNull())
    .addColumn('lancado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('lancado_depois', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('reverte_id', 'uuid', (col) => col.references('pagamento.id').unique())
    .addColumn('motivo', 'text')
    .addCheckConstraint('pagamento_conta', sql`(comanda_id is null) <> (pedido_id is null)`)
    .addCheckConstraint('pagamento_soma', sql`valor_centavos = produtos_centavos + entrega_centavos + servico_centavos + gorjeta_centavos`)
    .addCheckConstraint(
      'pagamento_sinal',
      sql`(reverte_id is null and valor_centavos > 0 and least(produtos_centavos, entrega_centavos, servico_centavos, gorjeta_centavos) >= 0)
        or (reverte_id is not null and motivo is not null and greatest(produtos_centavos, entrega_centavos, servico_centavos, gorjeta_centavos) <= 0)`,
    )
    .addCheckConstraint('pagamento_destino', sql`(destino = 'caixa') = (turno_id is not null) and (destino = 'entregador') = (entregador_id is not null)`)
    .execute();
  await db.schema.createIndex('pagamento_comanda_idx').on('pagamento').column('comanda_id').execute();
  await db.schema.createIndex('pagamento_pedido_idx').on('pagamento').column('pedido_id').execute();

  // FIN-016: devolução fica pendente até a saída real ser confirmada.
  await db.schema
    .createTable('devolucao')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('comanda_id', 'uuid', (col) => col.references('comanda.id'))
    .addColumn('pedido_id', 'uuid', (col) => col.references('pedido.id'))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos > 0`))
    .addColumn('meio', 'text', (col) => col.notNull().check(sql`meio in ('dinheiro', 'pix', 'credito', 'debito', 'vale')`))
    .addColumn('motivo', 'text', (col) => col.notNull())
    .addColumn('pedido_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('pedido_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('confirmado_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('confirmado_em', 'timestamptz')
    .addColumn('movimento_caixa_id', 'uuid', (col) => col.references('movimento_caixa.id'))
    .addCheckConstraint('devolucao_conta', sql`(comanda_id is null) <> (pedido_id is null)`)
    .execute();

  // Dinheiro devolvido ao cliente sai da gaveta.
  await sql`alter table movimento_caixa drop constraint movimento_caixa_tipo_check`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_tipo_check check (tipo in ('suprimento', 'sangria', 'despesa', 'venda', 'devolucao_entregador', 'reversao', 'devolucao_cliente'))`.execute(db);
  await sql`alter table movimento_caixa drop constraint movimento_caixa_sinal`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_sinal check (
      (tipo in ('suprimento', 'venda', 'devolucao_entregador') and valor_centavos > 0)
      or (tipo in ('sangria', 'despesa', 'devolucao_cliente') and valor_centavos < 0)
      or tipo = 'reversao')`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('devolucao').execute();
  await db.schema.dropTable('pagamento').execute();
  for (const tabela of ['comanda', 'pedido'] as const) {
    await db.schema
      .alterTable(tabela)
      .dropColumn('servico_centesimos')
      .dropColumn('servico_removido_em')
      .dropColumn('servico_removido_por')
      .dropColumn('servico_removido_motivo')
      .execute();
  }
  await sql`delete from parametro where chave in ('servico_percentual_centesimos', 'servico_canais')`.execute(db);
}
