import { sql, type Kysely } from 'kysely';

/**
 * EST-10: acesso só pela rede do restaurante, com a permissão "Entrar fora do restaurante".
 * Os aparelhos do restaurante (o computador do caixa) mantêm o endereço da rede em dia.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('aparelho_restaurante')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('nome', 'text', (col) => col.notNull())
    .addColumn('codigo_hash', 'text', (col) => col.notNull().unique())
    .addColumn('criado_por', 'uuid', (col) => col.notNull().references('pessoa.id'))
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('ultimo_ipv4', 'text')
    .addColumn('ultimo_ipv6', 'text')
    .addColumn('visto_em', 'timestamptz')
    .addColumn('revogado_em', 'timestamptz')
    .execute();

  // Quem já está cadastrado recebe o padrão decidido: gerente e entregadores entram de fora.
  await sql`
    insert into pessoa_permissao (pessoa_id, permissao)
    select id, 'acesso_externo' from pessoa where perfil in ('gerente', 'entregador')
    on conflict do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from pessoa_permissao where permissao = 'acesso_externo'`.execute(db);
  await db.schema.dropTable('aparelho_restaurante').execute();
}
