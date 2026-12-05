import { sql, type Kysely } from 'kysely';

/** MES-001 (decisões do proprietário de 05/12/2026): QR Code na mesa, pedido pela mesa e chamados. */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table pedido drop constraint pedido_origem_check`.execute(db);
  await sql`alter table pedido add constraint pedido_origem_check check (origem in ('equipe', 'cardapio', 'mesa'))`.execute(db);
  // Um código secreto por mesa; trocar o código invalida o QR impresso.
  await db.schema
    .createTable('mesa_qr')
    .addColumn('mesa', 'integer', (col) => col.primaryKey().check(sql`mesa > 0`))
    .addColumn('codigo', 'text', (col) => col.notNull().unique())
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema
    .createTable('mesa_chamado')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('mesa', 'integer', (col) => col.notNull().check(sql`mesa > 0`))
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('garcom', 'conta')`))
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('atendido_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('atendido_em', 'timestamptz')
    .execute();
  // Um chamado aberto de cada tipo por mesa: tocar de novo não repete o aviso.
  await sql`create unique index mesa_chamado_aberto on mesa_chamado (mesa, tipo) where atendido_em is null`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('mesa_chamado').execute();
  await db.schema.dropTable('mesa_qr').execute();
  await sql`alter table pedido drop constraint pedido_origem_check`.execute(db);
  await sql`alter table pedido add constraint pedido_origem_check check (origem in ('equipe', 'cardapio'))`.execute(db);
}
