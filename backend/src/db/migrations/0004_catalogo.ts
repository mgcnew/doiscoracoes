import { sql, type Kysely } from 'kysely';

/**
 * Catálogo único (D-02, C-10, C-11): uma lista de produtos para salão, balcão,
 * delivery e cardápio do cliente. Preços em centavos (invariante 13).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('categoria')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('nome', 'text', (col) => col.notNull().unique().check(sql`length(trim(nome)) > 0`))
    .addColumn('ordem', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('ativo', 'boolean', (col) => col.notNull().defaultTo(true))
    .execute();

  // Tamanhos de pizza são do restaurante, não de cada sabor: meio a meio junta dois sabores do mesmo tamanho.
  await db.schema
    .createTable('tamanho')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('nome', 'text', (col) => col.notNull().unique())
    .addColumn('fatias', 'integer')
    .addColumn('ordem', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('ativo', 'boolean', (col) => col.notNull().defaultTo(true))
    .execute();

  await db.schema
    .createTable('produto')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('categoria_id', 'uuid', (col) => col.notNull().references('categoria.id'))
    .addColumn('nome', 'text', (col) => col.notNull().check(sql`length(trim(nome)) > 0`))
    .addColumn('descricao', 'text')
    // "pizza" tem preço por tamanho e aceita meio a meio; "item" tem um preço só.
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('pizza', 'item')`))
    // Disponibilidade comercial, independente do saldo de estoque (C-12).
    .addColumn('disponivel', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('controla_estoque', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('turnos', sql`text[]`, (col) => col.notNull().defaultTo(sql`'{almoco,noite}'`))
    .addColumn('ordem', 'integer', (col) => col.notNull().defaultTo(0))
    // Produto com histórico não se apaga: sai do catálogo.
    .addColumn('ativo', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('atualizado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('produto_turnos_validos', sql`turnos <@ '{almoco,noite}'::text[] and cardinality(turnos) > 0`)
    .execute();
  await db.schema.createIndex('produto_nome_categoria_uk').on('produto').columns(['categoria_id', 'nome']).unique().execute();

  // Preço de venda: um por tamanho na pizza; um só (tamanho nulo) no item.
  await db.schema
    .createTable('variacao')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('produto_id', 'uuid', (col) => col.notNull().references('produto.id'))
    .addColumn('tamanho_id', 'uuid', (col) => col.references('tamanho.id'))
    .addColumn('preco_centavos', 'integer', (col) => col.notNull().check(sql`preco_centavos >= 0`))
    .addColumn('ativo', 'boolean', (col) => col.notNull().defaultTo(true))
    .execute();
  await sql`create unique index variacao_produto_tamanho_uk on variacao (produto_id, coalesce(tamanho_id, '00000000-0000-0000-0000-000000000000'))`.execute(db);

  // Bordas e adicionais: preço próprio (por tamanho, se precisar) e compatibilidade por categoria (C-10).
  await db.schema
    .createTable('complemento')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('borda', 'adicional')`))
    .addColumn('nome', 'text', (col) => col.notNull())
    .addColumn('disponivel', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('ativo', 'boolean', (col) => col.notNull().defaultTo(true))
    .execute();
  await db.schema.createIndex('complemento_tipo_nome_uk').on('complemento').columns(['tipo', 'nome']).unique().execute();

  await db.schema
    .createTable('complemento_preco')
    .addColumn('complemento_id', 'uuid', (col) => col.notNull().references('complemento.id'))
    // Nulo: o mesmo preço em qualquer tamanho.
    .addColumn('tamanho_id', 'uuid', (col) => col.references('tamanho.id'))
    .addColumn('preco_centavos', 'integer', (col) => col.notNull().check(sql`preco_centavos >= 0`))
    .execute();
  await sql`create unique index complemento_preco_uk on complemento_preco (complemento_id, coalesce(tamanho_id, '00000000-0000-0000-0000-000000000000'))`.execute(db);

  await db.schema
    .createTable('complemento_categoria')
    .addColumn('complemento_id', 'uuid', (col) => col.notNull().references('complemento.id'))
    .addColumn('categoria_id', 'uuid', (col) => col.notNull().references('categoria.id'))
    .addPrimaryKeyConstraint('complemento_categoria_pk', ['complemento_id', 'categoria_id'])
    .execute();

  // Promoções (C-11): percentual ou preço fixo, com vigência, dias, horário e canais.
  await db.schema
    .createTable('promocao')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('nome', 'text', (col) => col.notNull().check(sql`length(trim(nome)) > 0`))
    .addColumn('descricao', 'text')
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('percentual', 'preco_fixo')`))
    // Percentual em centésimos de ponto (1000 = 10%); preço fixo em centavos.
    .addColumn('valor', 'integer', (col) => col.notNull().check(sql`valor > 0`))
    .addColumn('inicio', 'date', (col) => col.notNull())
    .addColumn('fim', 'date')
    // 0 = domingo … 6 = sábado; vazio = todos os dias.
    .addColumn('dias_semana', sql`smallint[]`, (col) => col.notNull().defaultTo(sql`'{}'`))
    .addColumn('hora_inicio', 'time')
    .addColumn('hora_fim', 'time')
    .addColumn('canais', sql`text[]`, (col) => col.notNull())
    // Ligada ou pausada por quem administra; "agendada" e "encerrada" saem das datas.
    .addColumn('estado', 'text', (col) => col.notNull().defaultTo('ativa').check(sql`estado in ('ativa', 'pausada', 'rascunho')`))
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('promocao_percentual_ate_100', sql`tipo <> 'percentual' or valor <= 10000`)
    .addCheckConstraint('promocao_fim_depois_inicio', sql`fim is null or fim >= inicio`)
    .addCheckConstraint('promocao_horario', sql`(hora_inicio is null) = (hora_fim is null)`)
    .addCheckConstraint('promocao_canais', sql`cardinality(canais) > 0 and canais <@ '{salao,balcao,retirada,delivery}'::text[]`)
    .addCheckConstraint('promocao_dias', sql`dias_semana <@ '{0,1,2,3,4,5,6}'::smallint[]`)
    .execute();

  // Alvo: o produto inteiro (variação nula) ou uma variação específica.
  await db.schema
    .createTable('promocao_alvo')
    .addColumn('promocao_id', 'uuid', (col) => col.notNull().references('promocao.id'))
    .addColumn('produto_id', 'uuid', (col) => col.notNull().references('produto.id'))
    .addColumn('variacao_id', 'uuid', (col) => col.references('variacao.id'))
    .execute();
  await sql`create unique index promocao_alvo_uk on promocao_alvo (promocao_id, produto_id, coalesce(variacao_id, '00000000-0000-0000-0000-000000000000'))`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const t of ['promocao_alvo', 'promocao', 'complemento_categoria', 'complemento_preco', 'complemento', 'variacao', 'produto', 'tamanho', 'categoria']) {
    await db.schema.dropTable(t).execute();
  }
}
