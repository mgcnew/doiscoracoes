import { sql, type Kysely } from 'kysely';

/**
 * Financeiro (etapa 9a): contas financeiras com saldo calculado (FIN-014), contas a pagar com
 * pagamento parcial e parcelas (FIN-017, C-Q08), contas a receber e fiado (FIN-004 a FIN-006,
 * C-Q06), transferência e retirada pessoal (FIN-012, FIN-013). Nada é reescrito: corrigir é
 * lançar a reversão vinculada.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // Categorias de exemplo; "fixa" ou "variável" para o resumo de despesas.
  await sql`insert into parametro (chave, valor) values
    ('categorias_financeiro', '[{"nome":"Alimentos","tipo":"variavel"},{"nome":"Bebidas","tipo":"variavel"},{"nome":"Gás e energia","tipo":"variavel"},{"nome":"Aluguel e fixas","tipo":"fixa"},{"nome":"Impostos","tipo":"fixa"},{"nome":"Manutenção","tipo":"variavel"},{"nome":"Funcionários","tipo":"fixa"},{"nome":"Outras","tipo":"variavel"}]')
  on conflict do nothing`.execute(db);

  await db.schema
    .createTable('conta_financeira')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('nome', 'text', (col) => col.notNull().unique())
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('banco', 'maquininha', 'outra')`))
    .addColumn('saldo_inicial_centavos', 'integer', (col) => col.notNull())
    .addColumn('saldo_inicial_em', 'date', (col) => col.notNull())
    // Seção 5.2: a conta onde cai o Pix direto do cliente (uma só).
    .addColumn('recebe_pix', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('ativa', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('criada_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('criada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await sql`create unique index conta_financeira_pix_uk on conta_financeira ((true)) where recebe_pix`.execute(db);

  // FIN-014: o saldo do extrato é só informado; o calculado vem dos lançamentos.
  await db.schema
    .createTable('saldo_informado')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('conta_id', 'uuid', (col) => col.notNull().references('conta_financeira.id'))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull())
    .addColumn('informado_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('informado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('conta_pagar')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('fornecedor', 'text', (col) => col.notNull())
    .addColumn('descricao', 'text')
    .addColumn('categoria', 'text', (col) => col.notNull())
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos > 0`))
    .addColumn('vencimento', 'date', (col) => col.notNull())
    // C-Q08: parcelas do mesmo lançamento compartilham o grupo.
    .addColumn('grupo_id', 'uuid', (col) => col.notNull())
    .addColumn('parcela', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('parcelas', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('linha_digitavel', 'text')
    // FIN-017: recorrente gera o próximo vencimento quando é quitada.
    .addColumn('recorrente', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('criada_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('criada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('cancelada_em', 'timestamptz')
    .addColumn('cancelada_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('motivo_cancelamento', 'text')
    .addCheckConstraint('conta_pagar_parcela', sql`parcela between 1 and parcelas`)
    .execute();
  await db.schema.createIndex('conta_pagar_vencimento_idx').on('conta_pagar').column('vencimento').execute();

  await db.schema
    .createTable('conta_pagar_pagamento')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('chave', 'text', (col) => col.notNull().unique())
    .addColumn('conta_pagar_id', 'uuid', (col) => col.notNull().references('conta_pagar.id'))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos <> 0`))
    .addColumn('pago_em', 'date', (col) => col.notNull())
    .addColumn('origem', 'text', (col) => col.notNull().check(sql`origem in ('conta', 'caixa')`))
    .addColumn('conta_id', 'uuid', (col) => col.references('conta_financeira.id'))
    .addColumn('movimento_caixa_id', 'uuid', (col) => col.references('movimento_caixa.id'))
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('lancado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('reverte_id', 'uuid', (col) => col.references('conta_pagar_pagamento.id').unique())
    .addColumn('motivo', 'text')
    .addCheckConstraint('cpp_origem', sql`(origem = 'conta') = (conta_id is not null) and (origem = 'caixa') = (movimento_caixa_id is not null)`)
    .addCheckConstraint('cpp_sinal', sql`(reverte_id is null and valor_centavos > 0) or (reverte_id is not null and valor_centavos < 0 and motivo is not null)`)
    .execute();

  // FIN-004, FIN-005: o fiado não é pagamento; o saldo vira conta a receber.
  await db.schema
    .createTable('conta_receber')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('cliente_nome', 'text', (col) => col.notNull())
    .addColumn('cliente_telefone', 'text')
    .addColumn('descricao', 'text', (col) => col.notNull())
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos > 0`))
    .addColumn('vencimento', 'date')
    .addColumn('comanda_id', 'uuid', (col) => col.references('comanda.id'))
    .addColumn('pedido_id', 'uuid', (col) => col.references('pedido.id'))
    .addColumn('autorizado_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('motivo', 'text')
    .addColumn('criada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('conta_receber_recebimento')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('chave', 'text', (col) => col.notNull().unique())
    .addColumn('conta_receber_id', 'uuid', (col) => col.notNull().references('conta_receber.id'))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos > 0`))
    .addColumn('meio', 'text', (col) => col.notNull().check(sql`meio in ('dinheiro', 'pix')`))
    .addColumn('conta_id', 'uuid', (col) => col.references('conta_financeira.id'))
    .addColumn('movimento_caixa_id', 'uuid', (col) => col.references('movimento_caixa.id'))
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('recebido_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('crr_destino', sql`(meio = 'dinheiro') = (movimento_caixa_id is not null) and (meio = 'pix') = (conta_id is not null)`)
    .execute();

  // Movimentos manuais das contas: transferência (par ligado), retirada pessoal, ajuste.
  await db.schema
    .createTable('lancamento_conta')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('conta_id', 'uuid', (col) => col.notNull().references('conta_financeira.id'))
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('transferencia', 'retirada_pessoal', 'ajuste')`))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos <> 0`))
    .addColumn('descricao', 'text', (col) => col.notNull())
    .addColumn('transferencia_id', 'uuid')
    // FIN-012: de quem é a retirada.
    .addColumn('pessoa_id', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('ocorrido_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('lancamento_transferencia', sql`(tipo = 'transferencia') = (transferencia_id is not null)`)
    .addCheckConstraint('lancamento_retirada', sql`tipo <> 'retirada_pessoal' or (pessoa_id is not null and valor_centavos < 0)`)
    .execute();

  // Recebimento de fiado em dinheiro entra no caixa; não é venda nova.
  await sql`alter table movimento_caixa drop constraint movimento_caixa_tipo_check`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_tipo_check check (tipo in ('suprimento', 'sangria', 'despesa', 'venda', 'devolucao_entregador', 'reversao', 'devolucao_cliente', 'remuneracao_entregador', 'recebimento_fiado'))`.execute(db);
  await sql`alter table movimento_caixa drop constraint movimento_caixa_sinal`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_sinal check (
      (tipo in ('suprimento', 'venda', 'devolucao_entregador', 'recebimento_fiado') and valor_centavos > 0)
      or (tipo in ('sangria', 'despesa', 'devolucao_cliente', 'remuneracao_entregador') and valor_centavos < 0)
      or tipo = 'reversao')`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const t of ['lancamento_conta', 'conta_receber_recebimento', 'conta_receber', 'conta_pagar_pagamento', 'conta_pagar', 'saldo_informado', 'conta_financeira']) {
    await db.schema.dropTable(t).execute();
  }
  await sql`delete from parametro where chave = 'categorias_financeiro'`.execute(db);
}
