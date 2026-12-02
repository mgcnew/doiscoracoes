import { sql, type Kysely } from 'kysely';

/**
 * Etapa 9b: recebíveis da maquininha e conciliação (FIN-015, FIN-066, C-Q02), repasse de taxa de
 * serviço e gorjeta a funcionários (FIN-059, FIN-060), adiantamentos (FIN-011) e retirada pessoal
 * pelo caixa (FIN-012).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // FIN-066: taxa (centésimos de ponto) e prazo (dias) opcionais por meio; vazio = valor cheio, sem data.
  await sql`insert into parametro (chave, valor) values ('maquininha_taxas', '{}') on conflict do nothing`.execute(db);

  // A conta interna da maquininha (uma só): recebe as vendas na hora e repassa ao conciliar.
  await db.schema.alterTable('conta_financeira').addColumn('recebe_maquininha', 'boolean', (col) => col.notNull().defaultTo(false)).execute();
  await sql`create unique index conta_financeira_maquininha_uk on conta_financeira ((true)) where recebe_maquininha`.execute(db);

  await db.schema
    .createTable('conciliacao_maquininha')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('chave', 'text', (col) => col.notNull().unique())
    .addColumn('conta_destino_id', 'uuid', (col) => col.notNull().references('conta_financeira.id'))
    .addColumn('esperado_centavos', 'integer', (col) => col.notNull().check(sql`esperado_centavos > 0`))
    .addColumn('creditado_centavos', 'integer', (col) => col.notNull().check(sql`creditado_centavos >= 0`))
    // A diferença é despesa de taxa da operadora (FIN-066).
    .addColumn('taxa_centavos', 'integer', (col) => col.notNull())
    .addColumn('creditado_em', 'date', (col) => col.notNull())
    .addColumn('referencia', 'text')
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('lancado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('conciliacao_taxa', sql`taxa_centavos = esperado_centavos - creditado_centavos`)
    .execute();
  await db.schema
    .createTable('conciliacao_item')
    .addColumn('conciliacao_id', 'uuid', (col) => col.notNull().references('conciliacao_maquininha.id'))
    .addColumn('pagamento_id', 'uuid', (col) => col.references('pagamento.id').unique())
    .addColumn('repasse_id', 'uuid', (col) => col.references('repasse_entregador.id').unique())
    .addColumn('valor_centavos', 'integer', (col) => col.notNull())
    .addColumn('esperado_centavos', 'integer', (col) => col.notNull())
    .addCheckConstraint('conciliacao_item_origem', sql`(pagamento_id is null) <> (repasse_id is null)`)
    .execute();

  // FIN-059, FIN-060: repasse manual a funcionário, só depois do pagamento real.
  await db.schema
    .createTable('repasse_funcionario')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('chave', 'text', (col) => col.notNull().unique())
    .addColumn('categoria', 'text', (col) => col.notNull().check(sql`categoria in ('servico', 'gorjeta')`))
    .addColumn('pessoa_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos > 0`))
    .addColumn('origem', 'text', (col) => col.notNull().check(sql`origem in ('caixa', 'conta')`))
    .addColumn('conta_id', 'uuid', (col) => col.references('conta_financeira.id'))
    .addColumn('movimento_caixa_id', 'uuid', (col) => col.references('movimento_caixa.id'))
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('lancado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('repasse_funcionario_origem', sql`(origem = 'conta') = (conta_id is not null) and (origem = 'caixa') = (movimento_caixa_id is not null)`)
    .execute();

  // FIN-011: adiantamento e o acerto manual (desconto no salário ou devolução), sem folha.
  await db.schema
    .createTable('adiantamento')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('chave', 'text', (col) => col.notNull().unique())
    .addColumn('pessoa_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('adiantamento', 'acerto')`))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos > 0`))
    .addColumn('motivo', 'text', (col) => col.notNull())
    .addColumn('origem', 'text', (col) => col.check(sql`origem in ('caixa', 'conta')`))
    .addColumn('conta_id', 'uuid', (col) => col.references('conta_financeira.id'))
    .addColumn('movimento_caixa_id', 'uuid', (col) => col.references('movimento_caixa.id'))
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('lancado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('adiantamento_origem', sql`(tipo = 'acerto' and origem is null) or (tipo = 'adiantamento' and origem is not null)`)
    .execute();

  // Retirada pessoal no caixa vem com o proprietário.
  await db.schema.alterTable('movimento_caixa').addColumn('pessoa_id', 'uuid', (col) => col.references('pessoa.id')).execute();
  await sql`alter table movimento_caixa drop constraint movimento_caixa_tipo_check`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_tipo_check check (tipo in ('suprimento', 'sangria', 'despesa', 'venda', 'devolucao_entregador', 'reversao', 'devolucao_cliente', 'remuneracao_entregador', 'recebimento_fiado', 'repasse_funcionario', 'adiantamento', 'retirada_pessoal'))`.execute(db);
  await sql`alter table movimento_caixa drop constraint movimento_caixa_sinal`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_sinal check (
      (tipo in ('suprimento', 'venda', 'devolucao_entregador', 'recebimento_fiado') and valor_centavos > 0)
      or (tipo in ('sangria', 'despesa', 'devolucao_cliente', 'remuneracao_entregador', 'repasse_funcionario', 'adiantamento', 'retirada_pessoal') and valor_centavos < 0)
      or tipo = 'reversao')`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('movimento_caixa').dropColumn('pessoa_id').execute();
  for (const t of ['adiantamento', 'repasse_funcionario', 'conciliacao_item', 'conciliacao_maquininha']) await db.schema.dropTable(t).execute();
  await db.schema.alterTable('conta_financeira').dropColumn('recebe_maquininha').execute();
  await sql`delete from parametro where chave = 'maquininha_taxas'`.execute(db);
}
