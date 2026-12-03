import { sql, type Kysely } from 'kysely';

/**
 * Funcionários (FUN-001 a FUN-003): acesso ao sistema opcional, ficha com dados pessoais e de
 * pagamento (só proprietários), documentos anexados e contas a pagar geradas pelo salário.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // FUN-001: quem não usa o sistema fica sem PIN e fora da tela de entrada.
  await db.schema.alterTable('pessoa').addColumn('acesso', 'boolean', (col) => col.notNull().defaultTo(true)).execute();

  await db.schema
    .createTable('funcionario_ficha')
    .addColumn('pessoa_id', 'uuid', (col) => col.primaryKey().references('pessoa.id'))
    .addColumn('cpf', 'text', (col) => col.unique())
    .addColumn('rg', 'text')
    .addColumn('nascimento', 'date')
    .addColumn('endereco', 'text')
    .addColumn('contato_emergencia', 'text')
    .addColumn('dados_pagamento', 'text')
    .addColumn('observacoes', 'text')
    .addColumn('admissao', 'date')
    .addColumn('desligamento', 'date')
    .addColumn('motivo_desligamento', 'text')
    // FUN-002: valor de cada pagamento; dias do mês (mensal, quinzenal) ou dia da semana (semanal, 0 = domingo).
    .addColumn('salario_centavos', 'integer', (col) => col.check(sql`salario_centavos > 0`))
    .addColumn('periodicidade', 'text', (col) => col.check(sql`periodicidade in ('mensal', 'quinzenal', 'semanal')`))
    .addColumn('dias', 'jsonb')
    .addColumn('atualizada_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('atualizada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('ficha_salario_completo', sql`(salario_centavos is null) = (periodicidade is null) and (periodicidade is null) = (dias is null)`)
    .execute();

  await db.schema
    .createTable('funcionario_documento')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('pessoa_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('nome', 'text', (col) => col.notNull())
    .addColumn('tipo_mime', 'text', (col) => col.notNull())
    .addColumn('tamanho', 'integer', (col) => col.notNull())
    // Nome do arquivo na pasta do servidor; nunca o nome enviado pela pessoa.
    .addColumn('arquivo', 'text', (col) => col.notNull().unique())
    .addColumn('enviado_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('enviado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    // Arquivado some da lista; o arquivo fica até a regra de retenção (seção 8, item 21).
    .addColumn('arquivado_em', 'timestamptz')
    .addColumn('arquivado_por', 'uuid', (col) => col.references('pessoa.id'))
    .execute();
  await db.schema.createIndex('funcionario_documento_pessoa_idx').on('funcionario_documento').column('pessoa_id').execute();

  // FUN-002: conta de salário ligada ao funcionário, uma por vencimento.
  await db.schema.alterTable('conta_pagar').addColumn('funcionario_id', 'uuid', (col) => col.references('pessoa.id')).execute();
  await sql`create unique index conta_pagar_salario_unica on conta_pagar (funcionario_id, vencimento) where funcionario_id is not null and cancelada_em is null`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop index if exists conta_pagar_salario_unica`.execute(db);
  await db.schema.alterTable('conta_pagar').dropColumn('funcionario_id').execute();
  await db.schema.dropTable('funcionario_documento').execute();
  await db.schema.dropTable('funcionario_ficha').execute();
  await db.schema.alterTable('pessoa').dropColumn('acesso').execute();
}
