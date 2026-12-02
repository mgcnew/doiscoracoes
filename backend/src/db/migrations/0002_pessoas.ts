import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('pessoa')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('nome', 'text', (col) => col.notNull().check(sql`length(trim(nome)) > 0`))
    .addColumn('apelido', 'text')
    // Cargo é o que aparece na tela ("Gerente"); perfil é o que decide o acesso (EST-06).
    .addColumn('cargo', 'text', (col) => col.notNull())
    .addColumn('perfil', 'text', (col) =>
      col.notNull().check(sql`perfil in ('proprietario', 'gerente', 'caixa', 'atendente', 'entregador')`),
    )
    .addColumn('tela_inicial', 'text', (col) => col.check(sql`tela_inicial in ('mesas', 'pedidos')`))
    .addColumn('celular', 'text')
    .addColumn('ativo', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('atualizado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    // Só atendentes e garçons escolhem a tela inicial (C-06).
    .addCheckConstraint('pessoa_tela_inicial_atendente', sql`(perfil = 'atendente') = (tela_inicial is not null)`)
    .execute();

  await db.schema
    .createTable('pessoa_permissao')
    .addColumn('pessoa_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('permissao', 'text', (col) => col.notNull())
    .addPrimaryKeyConstraint('pessoa_permissao_pk', ['pessoa_id', 'permissao'])
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('pessoa_permissao').execute();
  await db.schema.dropTable('pessoa').execute();
}
