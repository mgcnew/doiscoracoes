import { sql, type Kysely } from 'kysely';

/**
 * Pedidos e comandas (D-08, D-10, D-12, C-Q10). Um pedido único com estados centralizados;
 * a comanda da mesa junta vários pedidos. Valores em centavos (invariante 13).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // Parâmetros simples do restaurante (seção 6 do Mestre), chave → valor JSON.
  await db.schema
    .createTable('parametro')
    .addColumn('chave', 'text', (col) => col.primaryKey())
    .addColumn('valor', 'jsonb', (col) => col.notNull())
    .addColumn('atualizado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await sql`
    insert into parametro (chave, valor) values
      ('mesas_quantidade', '12'),
      ('motivos_recusa', '["Endereço fora da área de entrega", "Item indisponível", "Restaurante fechando", "Pedido duplicado", "Outro motivo"]')
  `.execute(db);

  // D-12: número contínuo, sem reinício diário. Contador com trava em vez de sequence,
  // para uma transação desfeita não deixar buraco (critério 25).
  await db.schema
    .createTable('contador')
    .addColumn('nome', 'text', (col) => col.primaryKey())
    .addColumn('valor', 'bigint', (col) => col.notNull())
    .execute();
  await sql`insert into contador (nome, valor) values ('pedido', 1000)`.execute(db);

  await db.schema
    .createTable('comanda')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('mesa', 'integer', (col) => col.notNull().check(sql`mesa > 0`))
    .addColumn('aberta_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('aberta_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('fechada_em', 'timestamptz')
    .execute();
  // D-10: uma comanda aberta por mesa.
  await sql`create unique index comanda_mesa_aberta_uk on comanda (mesa) where fechada_em is null`.execute(db);

  await db.schema
    .createTable('pedido')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('numero', 'bigint', (col) => col.notNull().unique())
    .addColumn('canal', 'text', (col) => col.notNull().check(sql`canal in ('salao', 'balcao', 'retirada', 'delivery')`))
    .addColumn('origem', 'text', (col) => col.notNull().defaultTo('equipe').check(sql`origem in ('equipe', 'cardapio')`))
    .addColumn('comanda_id', 'uuid', (col) => col.references('comanda.id'))
    .addColumn('mesa', 'integer')
    // Como chamar no balcão, ou o cliente do delivery. Cópia do momento do pedido (FIN-033).
    .addColumn('cliente_nome', 'text')
    .addColumn('cliente_telefone', 'text')
    .addColumn('endereco', 'text')
    .addColumn('taxa_entrega_centavos', 'integer', (col) => col.notNull().defaultTo(0).check(sql`taxa_entrega_centavos >= 0`))
    // Sem o cálculo por rota (etapa 11), a taxa é informada pela equipe e fica marcada (FIN-040).
    .addColumn('taxa_entrega_manual', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('observacao', 'text')
    .addColumn('etapa', 'text', (col) =>
      col.notNull().check(sql`etapa in ('aguardando', 'preparo', 'pronto', 'entrega', 'concluido', 'recusado')`),
    )
    .addColumn('entregador_id', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('motivo_recusa', 'text')
    .addColumn('criado_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('preparo_em', 'timestamptz')
    .addColumn('pronto_em', 'timestamptz')
    .addColumn('saiu_em', 'timestamptz')
    .addColumn('encerrado_em', 'timestamptz')
    .addCheckConstraint('pedido_mesa_salao', sql`(canal = 'salao') = (comanda_id is not null and mesa is not null)`)
    .addCheckConstraint('pedido_taxa_delivery', sql`canal = 'delivery' or taxa_entrega_centavos = 0`)
    .execute();
  await db.schema.createIndex('pedido_etapa_idx').on('pedido').columns(['etapa', 'criado_em']).execute();

  await db.schema
    .createTable('pedido_item')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('pedido_id', 'uuid', (col) => col.notNull().references('pedido.id'))
    .addColumn('ordem', 'integer', (col) => col.notNull())
    .addColumn('quantidade', 'integer', (col) => col.notNull().check(sql`quantidade > 0`))
    // Cópia do que foi vendido: descrição, variações, complementos e preço do momento.
    .addColumn('descricao', 'text', (col) => col.notNull())
    .addColumn('variacoes', sql`uuid[]`, (col) => col.notNull())
    .addColumn('complementos', sql`uuid[]`, (col) => col.notNull().defaultTo(sql`'{}'`))
    .addColumn('unitario_centavos', 'integer', (col) => col.notNull().check(sql`unitario_centavos >= 0`))
    .addColumn('promocoes', 'jsonb', (col) => col.notNull().defaultTo(sql`'[]'`))
    // PRC-001: desconto manual por unidade, sobre o preço já promocional.
    .addColumn('desconto_centavos', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('desconto_motivo', 'text')
    .addColumn('desconto_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('observacao', 'text')
    .addCheckConstraint('pedido_item_desconto', sql`desconto_centavos >= 0 and desconto_centavos <= unitario_centavos`)
    .addCheckConstraint('pedido_item_desconto_motivo', sql`desconto_centavos = 0 or (desconto_motivo is not null and desconto_por is not null)`)
    .execute();
  await db.schema.createIndex('pedido_item_pedido_idx').on('pedido_item').column('pedido_id').execute();

  // Linha do tempo do pedido; nunca reescrita (invariante 9).
  await db.schema
    .createTable('pedido_evento')
    .addColumn('id', 'bigint', (col) => col.primaryKey().generatedAlwaysAsIdentity())
    .addColumn('pedido_id', 'uuid', (col) => col.notNull().references('pedido.id'))
    .addColumn('ocorrido_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('autor_id', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('evento', 'text', (col) => col.notNull())
    .execute();
  await db.schema.createIndex('pedido_evento_pedido_idx').on('pedido_evento').column('pedido_id').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const t of ['pedido_evento', 'pedido_item', 'pedido', 'comanda', 'contador', 'parametro']) {
    await db.schema.dropTable(t).execute();
  }
}
