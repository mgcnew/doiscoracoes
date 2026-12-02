import { sql, type Kysely } from 'kysely';

/**
 * Compras, fornecedores e estoque (FIN-018 a FIN-031, C-Q05). Quantidades em milésimos da unidade
 * base (1 kg = 1000), para kg e litro sem erro de arredondamento. Saldo do estoque é a soma dos
 * movimentos: nunca é digitado. Compra, recebimento e pagamento são operações separadas (FIN-018).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('fornecedor')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('nome', 'text', (col) => col.notNull())
    // FIN-030: CPF ou CNPJ opcional, único quando informado (só os dígitos).
    .addColumn('documento', 'text', (col) => col.unique())
    .addColumn('contato', 'text')
    .addColumn('observacoes', 'text')
    // FIN-031: condição padrão, editável na compra.
    .addColumn('condicao_padrao', 'text')
    .addColumn('ativo', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('criado_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('item_estoque')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('nome', 'text', (col) => col.notNull().unique())
    .addColumn('categoria', 'text', (col) => col.notNull().check(sql`categoria in ('bebida', 'ingrediente', 'embalagem', 'limpeza', 'outro')`))
    .addColumn('unidade', 'text', (col) => col.notNull().check(sql`unidade in ('un', 'kg', 'l')`))
    // FIN-022: alerta de mínimo, sem pedido automático.
    .addColumn('minimo_mil', 'integer', (col) => col.notNull().defaultTo(0).check(sql`minimo_mil >= 0`))
    // FIN-027: custo médio ponderado por unidade base, em centésimos de centavo (precisão para kg).
    .addColumn('custo_medio', 'bigint', (col) => col.notNull().defaultTo(0))
    .addColumn('ativo', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('criado_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('compra')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('fornecedor_id', 'uuid', (col) => col.notNull().references('fornecedor.id'))
    .addColumn('numero_nota', 'text')
    // Chave da NF-e: a mesma nota não entra duas vezes.
    .addColumn('chave_nfe', 'text', (col) => col.unique())
    .addColumn('emitida_em', 'date', (col) => col.notNull())
    .addColumn('categoria', 'text', (col) => col.notNull())
    .addColumn('total_centavos', 'integer', (col) => col.notNull().check(sql`total_centavos > 0`))
    .addColumn('criada_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('criada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('recebida_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('recebida_em', 'timestamptz')
    .addColumn('cancelada_em', 'timestamptz')
    .addColumn('motivo_cancelamento', 'text')
    .execute();

  await db.schema
    .createTable('compra_item')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('compra_id', 'uuid', (col) => col.notNull().references('compra.id'))
    .addColumn('ordem', 'integer', (col) => col.notNull())
    .addColumn('descricao', 'text', (col) => col.notNull())
    .addColumn('item_estoque_id', 'uuid', (col) => col.references('item_estoque.id'))
    // FIN-026: a nota vem por embalagem ("8 fardos"); o fator converte para a unidade base.
    .addColumn('unidade_compra', 'text', (col) => col.notNull())
    .addColumn('quantidade_compra_mil', 'integer', (col) => col.notNull().check(sql`quantidade_compra_mil > 0`))
    .addColumn('fator_mil', 'integer', (col) => col.notNull().defaultTo(1000).check(sql`fator_mil > 0`))
    .addColumn('total_centavos', 'integer', (col) => col.notNull().check(sql`total_centavos >= 0`))
    // Conferência: o que chegou de fato, na unidade base.
    .addColumn('recebido_mil', 'integer', (col) => col.check(sql`recebido_mil >= 0`))
    .execute();

  // FIN-020, FIN-021, FIN-018: o saldo é a soma; nada é reescrito.
  await db.schema
    .createTable('movimento_estoque')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('item_id', 'uuid', (col) => col.notNull().references('item_estoque.id'))
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('entrada_compra', 'contagem', 'perda', 'ajuste')`))
    .addColumn('quantidade_mil', 'integer', (col) => col.notNull())
    .addColumn('compra_item_id', 'uuid', (col) => col.references('compra_item.id'))
    // Contagem: o que o sistema esperava e o que foi contado.
    .addColumn('esperado_mil', 'integer')
    .addColumn('contado_mil', 'integer')
    .addColumn('motivo', 'text')
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('ocorrido_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('movimento_estoque_contagem', sql`tipo <> 'contagem' or (esperado_mil is not null and contado_mil is not null)`)
    .addCheckConstraint('movimento_estoque_motivo', sql`tipo not in ('perda', 'ajuste') or motivo is not null`)
    .execute();
  await db.schema.createIndex('movimento_estoque_item_idx').on('movimento_estoque').columns(['item_id', 'ocorrido_em']).execute();

  // C-Q05: falta conferida vira pendência com o fornecedor; a conta segue o valor da nota.
  await db.schema
    .createTable('pendencia_fornecedor')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('compra_id', 'uuid', (col) => col.notNull().references('compra.id'))
    .addColumn('compra_item_id', 'uuid', (col) => col.notNull().references('compra_item.id').unique())
    .addColumn('quantidade_mil', 'integer', (col) => col.notNull().check(sql`quantidade_mil > 0`))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos >= 0`))
    // FIN-019: abatimento, crédito ou reembolso, resolvido à parte.
    .addColumn('resolucao', 'text', (col) => col.check(sql`resolucao in ('abatimento', 'credito', 'reembolso', 'entregue_depois')`))
    .addColumn('observacao', 'text')
    .addColumn('resolvida_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('resolvida_em', 'timestamptz')
    .execute();

  await db.schema
    .alterTable('conta_pagar')
    .addColumn('fornecedor_id', 'uuid', (col) => col.references('fornecedor.id'))
    .addColumn('compra_id', 'uuid', (col) => col.references('compra.id'))
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('conta_pagar').dropColumn('fornecedor_id').dropColumn('compra_id').execute();
  for (const t of ['pendencia_fornecedor', 'movimento_estoque', 'compra_item', 'compra', 'item_estoque', 'fornecedor']) await db.schema.dropTable(t).execute();
}
