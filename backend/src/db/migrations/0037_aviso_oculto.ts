import { sql, type Kysely } from 'kysely';

/**
 * AVI-002: avisos do sino que a pessoa limpou ou adiou. `itens` guarda o que havia no aviso
 * (contas, itens de estoque, pedidos...): ele só volta quando aparecer um item novo. `ate`
 * nulo: limpo; com data: "lembrar mais tarde", volta nessa hora.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('aviso_oculto')
    .addColumn('pessoa_id', 'uuid', (col) => col.notNull().references('pessoa.id').onDelete('cascade'))
    .addColumn('tipo', 'text', (col) => col.notNull())
    .addColumn('itens', sql`text[]`, (col) => col.notNull().defaultTo(sql`'{}'`))
    .addColumn('ate', 'timestamptz')
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint('aviso_oculto_pk', ['pessoa_id', 'tipo'])
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('aviso_oculto').execute();
}
