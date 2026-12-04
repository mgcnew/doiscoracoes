import { sql, type Kysely } from 'kysely';

/**
 * FIN-049 (decisão de 03/12/2026): o fundo de troco do entregador sai da gaveta do caixa e volta no
 * acerto. Entregar e devolver são movimentos internos da gaveta, nem receita nem despesa; o que não
 * voltou fica com o entregador, como pendência dele.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('fundo_entregador')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('chave', 'text', (col) => col.notNull().unique())
    .addColumn('entregador_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('periodo_id', 'uuid', (col) => col.references('periodo_entregador.id'))
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('entrega', 'devolucao')`))
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos > 0`))
    .addColumn('movimento_caixa_id', 'uuid', (col) => col.notNull().references('movimento_caixa.id'))
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('ocorrido_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema.createIndex('fundo_entregador_entregador').on('fundo_entregador').column('entregador_id').execute();

  await sql`alter table movimento_caixa drop constraint movimento_caixa_tipo_check`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_tipo_check check (tipo in ('suprimento', 'sangria', 'despesa', 'venda', 'devolucao_entregador', 'reversao', 'devolucao_cliente', 'remuneracao_entregador', 'recebimento_fiado', 'repasse_funcionario', 'adiantamento', 'retirada_pessoal', 'fundo_entregador', 'devolucao_fundo'))`.execute(db);
  await sql`alter table movimento_caixa drop constraint movimento_caixa_sinal`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_sinal check (
      (tipo in ('suprimento', 'venda', 'devolucao_entregador', 'recebimento_fiado', 'devolucao_fundo') and valor_centavos > 0)
      or (tipo in ('sangria', 'despesa', 'devolucao_cliente', 'remuneracao_entregador', 'repasse_funcionario', 'adiantamento', 'retirada_pessoal', 'fundo_entregador') and valor_centavos < 0)
      or tipo = 'reversao')`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('fundo_entregador').execute();
  await sql`delete from movimento_caixa where tipo in ('fundo_entregador', 'devolucao_fundo')`.execute(db);
  await sql`alter table movimento_caixa drop constraint movimento_caixa_tipo_check`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_tipo_check check (tipo in ('suprimento', 'sangria', 'despesa', 'venda', 'devolucao_entregador', 'reversao', 'devolucao_cliente', 'remuneracao_entregador', 'recebimento_fiado', 'repasse_funcionario', 'adiantamento', 'retirada_pessoal'))`.execute(db);
  await sql`alter table movimento_caixa drop constraint movimento_caixa_sinal`.execute(db);
  await sql`alter table movimento_caixa add constraint movimento_caixa_sinal check (
      (tipo in ('suprimento', 'venda', 'devolucao_entregador', 'recebimento_fiado') and valor_centavos > 0)
      or (tipo in ('sangria', 'despesa', 'devolucao_cliente', 'remuneracao_entregador', 'repasse_funcionario', 'adiantamento', 'retirada_pessoal') and valor_centavos < 0)
      or tipo = 'reversao')`.execute(db);
}
