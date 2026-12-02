import { sql, type Kysely } from 'kysely';

/**
 * Entregas e acerto do entregador (FIN-043 a FIN-057, FIN-065, C-Q04, C-Q16.3). O período do
 * entregador é independente do turno do caixa. Pendência é por evento: cada pagamento que ficou
 * com o entregador, menos os repasses ligados a ele. Nada é reescrito (FIN-045).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('periodo_entregador')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('entregador_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('iniciado_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('iniciado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    // FIN-057: pendências anteriores na abertura e quem deu ciência delas.
    .addColumn('pendencias_anteriores_centavos', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('ciencia_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('encerrado_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('encerrado_em', 'timestamptz')
    // FIN-044: a conferência pode encerrar com pendência justificada, sem quitação.
    .addColumn('justificativa_encerramento', 'text')
    .addCheckConstraint('periodo_ciencia', sql`pendencias_anteriores_centavos = 0 or ciencia_por is not null`)
    .execute();
  await sql`create unique index periodo_entregador_aberto_uk on periodo_entregador (entregador_id) where encerrado_em is null`.execute(db);

  // C-Q04: a remuneração é a taxa calculada pela rota, antes do desconto comercial na taxa cobrada.
  await db.schema
    .alterTable('pedido')
    .addColumn('periodo_entregador_id', 'uuid', (col) => col.references('periodo_entregador.id'))
    .addColumn('taxa_calculada_centavos', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('desconto_entrega_motivo', 'text')
    .addColumn('desconto_entrega_por', 'uuid', (col) => col.references('pessoa.id'))
    .execute();
  await sql`update pedido set taxa_calculada_centavos = taxa_entrega_centavos`.execute(db);
  await sql`alter table pedido add constraint pedido_desconto_entrega check (
      taxa_entrega_centavos <= taxa_calculada_centavos
      and (taxa_entrega_centavos = taxa_calculada_centavos or (desconto_entrega_motivo is not null and desconto_entrega_por is not null)))`.execute(db);

  // FIN-053, FIN-054: o entregador repassa ao restaurante o que recebeu; pode ser parcial.
  await db.schema
    .createTable('repasse_entregador')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('chave', 'text', (col) => col.notNull().unique())
    .addColumn('entregador_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos > 0`))
    // Dinheiro entra no caixa; Pix pela maquininha ou na conta da casa não passa pela gaveta.
    .addColumn('meio', 'text', (col) => col.notNull().check(sql`meio in ('dinheiro', 'maquininha', 'conta')`))
    .addColumn('referencia', 'text')
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('ocorrido_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('movimento_caixa_id', 'uuid', (col) => col.references('movimento_caixa.id'))
    .addCheckConstraint('repasse_caixa', sql`(meio = 'dinheiro') = (movimento_caixa_id is not null)`)
    .execute();
  await db.schema
    .createTable('repasse_item')
    .addColumn('repasse_id', 'uuid', (col) => col.notNull().references('repasse_entregador.id'))
    .addColumn('pagamento_id', 'uuid', (col) => col.notNull().references('pagamento.id'))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos > 0`))
    .addPrimaryKeyConstraint('repasse_item_pk', ['repasse_id', 'pagamento_id'])
    .execute();
  await db.schema.createIndex('repasse_item_pagamento_idx').on('repasse_item').column('pagamento_id').execute();

  // FIN-043, FIN-042, FIN-045: pagar a remuneração é operação separada; ajustes com motivo.
  await db.schema
    .createTable('remuneracao_lancamento')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('chave', 'text', (col) => col.unique())
    .addColumn('periodo_id', 'uuid', (col) => col.notNull().references('periodo_entregador.id'))
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('ajuste', 'pagamento')`))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos <> 0`))
    .addColumn('meio', 'text', (col) => col.check(sql`meio in ('dinheiro', 'pix')`))
    .addColumn('motivo', 'text')
    .addColumn('pedido_id', 'uuid', (col) => col.references('pedido.id'))
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('lancado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('movimento_caixa_id', 'uuid', (col) => col.references('movimento_caixa.id'))
    .addCheckConstraint(
      'remuneracao_tipo',
      sql`(tipo = 'ajuste' and motivo is not null and meio is null) or (tipo = 'pagamento' and valor_centavos > 0 and meio is not null)`,
    )
    .execute();

  // A remuneração paga em dinheiro sai da gaveta; é despesa operacional (FIN-058).
  await sql`alter table movimento_caixa drop constraint movimento_caixa_tipo_check`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_tipo_check check (tipo in ('suprimento', 'sangria', 'despesa', 'venda', 'devolucao_entregador', 'reversao', 'devolucao_cliente', 'remuneracao_entregador'))`.execute(db);
  await sql`alter table movimento_caixa drop constraint movimento_caixa_sinal`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_sinal check (
      (tipo in ('suprimento', 'venda', 'devolucao_entregador') and valor_centavos > 0)
      or (tipo in ('sangria', 'despesa', 'devolucao_cliente', 'remuneracao_entregador') and valor_centavos < 0)
      or tipo = 'reversao')`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('remuneracao_lancamento').execute();
  await db.schema.dropTable('repasse_item').execute();
  await db.schema.dropTable('repasse_entregador').execute();
  await sql`alter table pedido drop constraint pedido_desconto_entrega`.execute(db);
  await db.schema
    .alterTable('pedido')
    .dropColumn('periodo_entregador_id')
    .dropColumn('taxa_calculada_centavos')
    .dropColumn('desconto_entrega_motivo')
    .dropColumn('desconto_entrega_por')
    .execute();
  await db.schema.dropTable('periodo_entregador').execute();
}
