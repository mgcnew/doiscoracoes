import { sql, type Kysely } from 'kysely';

/**
 * Caixa do turno (EST-01, FIN-007 a FIN-010, C-Q07, FIN-067). Um caixa físico, um turno aberto
 * por vez. Movimentos nunca são apagados: corrigir é lançar a reversão vinculada (invariante 9).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`insert into parametro (chave, valor) values
    ('despesa_limite_aviso_centavos', '15000'),
    ('categorias_despesa', '["Compras do dia a dia", "Gás", "Manutenção", "Limpeza", "Embalagens", "Outros"]')
  on conflict do nothing`.execute(db);

  await db.schema
    .createTable('turno_caixa')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('periodo', 'text', (col) => col.notNull().check(sql`periodo in ('dia', 'noite')`))
    .addColumn('aberto_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('aberto_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    // FIN-009: fundo variável. Quem abre conta o dinheiro; o esperado é o que o turno anterior deixou.
    .addColumn('fundo_contado_centavos', 'integer', (col) => col.notNull().check(sql`fundo_contado_centavos >= 0`))
    .addColumn('fundo_esperado_centavos', 'integer')
    .addColumn('justificativa_abertura', 'text')
    .addColumn('fechado_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('fechado_em', 'timestamptz')
    .addColumn('esperado_centavos', 'integer')
    .addColumn('encontrado_centavos', 'integer')
    // FIN-007: sobra ou falta com justificativa; "não sei" é aceito.
    .addColumn('motivo_diferenca', 'text', (col) => col.check(sql`motivo_diferenca in ('sei', 'nao')`))
    .addColumn('justificativa_fechamento', 'text')
    .addColumn('reconhecido_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('reconhecido_em', 'timestamptz')
    .addCheckConstraint('turno_caixa_fechamento', sql`(fechado_em is null) = (encontrado_centavos is null)`)
    .execute();
  // EST-01: um único caixa físico em operação.
  await sql`create unique index turno_caixa_aberto_uk on turno_caixa ((true)) where fechado_em is null`.execute(db);

  await db.schema
    .createTable('movimento_caixa')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('turno_id', 'uuid', (col) => col.notNull().references('turno_caixa.id'))
    .addColumn('tipo', 'text', (col) =>
      col.notNull().check(sql`tipo in ('suprimento', 'sangria', 'despesa', 'venda', 'devolucao_entregador', 'reversao')`),
    )
    // Positivo entra na gaveta, negativo sai.
    .addColumn('valor_centavos', 'integer', (col) => col.notNull().check(sql`valor_centavos <> 0`))
    .addColumn('descricao', 'text', (col) => col.notNull())
    .addColumn('categoria', 'text')
    // Sangria: para onde foi o dinheiro (C-Q07).
    .addColumn('destino', 'text')
    .addColumn('autor_id', 'uuid', (col) => col.notNull().references('pessoa.id'))
    // Hora real do fato; difere de lancado_em quando foi lançado depois (FIN-067).
    .addColumn('ocorrido_em', 'timestamptz', (col) => col.notNull())
    .addColumn('lancado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('lancado_depois', 'boolean', (col) => col.notNull().defaultTo(false))
    // A reversão aponta para o movimento que corrige; cada um só pode ser revertido uma vez.
    .addColumn('reverte_id', 'uuid', (col) => col.references('movimento_caixa.id').unique())
    .addCheckConstraint('movimento_caixa_sinal', sql`
      (tipo in ('suprimento', 'venda', 'devolucao_entregador') and valor_centavos > 0)
      or (tipo in ('sangria', 'despesa') and valor_centavos < 0)
      or tipo = 'reversao'`)
    .addCheckConstraint('movimento_caixa_despesa', sql`tipo <> 'despesa' or categoria is not null`)
    .addCheckConstraint('movimento_caixa_sangria', sql`tipo <> 'sangria' or destino is not null`)
    .addCheckConstraint('movimento_caixa_reversao', sql`(tipo = 'reversao') = (reverte_id is not null)`)
    .execute();
  await db.schema.createIndex('movimento_caixa_turno_idx').on('movimento_caixa').columns(['turno_id', 'ocorrido_em']).execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('movimento_caixa').execute();
  await db.schema.dropTable('turno_caixa').execute();
  await sql`delete from parametro where chave in ('despesa_limite_aviso_centavos', 'categorias_despesa')`.execute(db);
}
