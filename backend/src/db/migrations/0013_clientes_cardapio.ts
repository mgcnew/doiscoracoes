import { sql, type Kysely } from 'kysely';

/**
 * Clientes (FIN-032, FIN-033), crédito do fiado (C-Q06, C-Q15), horários (C-05, C-Q16.1) e o
 * pedido do cardápio público (C-Q10, FIN-034, FIN-035).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // Valores de exemplo, editáveis em Configurações (seção 6 do Mestre: "a informar").
  await sql`insert into parametro (chave, valor) values
    ('horarios', ${JSON.stringify({
      turnos: [
        { id: 'almoco', nome: 'Almoço', inicio: '11:00', fim: '15:00' },
        { id: 'noite', nome: 'Noite', inicio: '18:00', fim: '23:30' },
      ],
      // 0 = domingo ... 6 = sábado
      dias: { 0: ['almoco', 'noite'], 1: [], 2: ['almoco', 'noite'], 3: ['almoco', 'noite'], 4: ['almoco', 'noite'], 5: ['almoco', 'noite'], 6: ['almoco', 'noite'] },
      especiais: [],
    })}::jsonb),
    ('cardapio_confirmacao_automatica', 'false'),
    ('taxa_entrega_cardapio_centavos', '800'),
    ('telefone_restaurante', '"(35) 3221-4400"')
  on conflict do nothing`.execute(db);

  await db.schema
    .createTable('cliente')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('nome', 'text', (col) => col.notNull())
    // Só os dígitos, com DDD. Telefone repetido só gera alerta (FIN-032).
    .addColumn('telefone', 'text')
    .addColumn('cpf', 'text', (col) => col.unique())
    .addColumn('observacoes', 'text')
    .addColumn('preferencias', sql`text[]`, (col) => col.notNull().defaultTo(sql`'{}'`))
    // Restrição completa: só com "Ver restrições completas"; a curta orienta quem atende.
    .addColumn('restricao', 'text')
    .addColumn('restricao_curta', 'text')
    // C-Q06, C-Q15: limite de fiado e restrição de crédito.
    .addColumn('limite_credito_centavos', 'integer', (col) => col.check(sql`limite_credito_centavos >= 0`))
    .addColumn('restricao_credito', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('ativo', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('criado_por', 'uuid', (col) => col.references('pessoa.id'))
    .addColumn('criado_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema.createIndex('cliente_telefone_idx').on('cliente').column('telefone').execute();

  await db.schema
    .createTable('cliente_endereco')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('cliente_id', 'uuid', (col) => col.notNull().references('cliente.id'))
    .addColumn('rotulo', 'text', (col) => col.notNull())
    .addColumn('endereco', 'text', (col) => col.notNull())
    .addColumn('preferido', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('ativo', 'boolean', (col) => col.notNull().defaultTo(true))
    .execute();

  await db.schema
    .alterTable('pedido')
    .addColumn('cliente_id', 'uuid', (col) => col.references('cliente.id'))
    // FIN-035: forma de pagamento escolhida no cardápio é intenção, não pagamento.
    .addColumn('pagamento_intencao', 'text')
    // Chave do aparelho do cliente: o mesmo envio não cria dois pedidos; também serve para acompanhar.
    .addColumn('chave_publica', 'text', (col) => col.unique())
    .execute();

  await db.schema
    .alterTable('conta_receber')
    .addColumn('cliente_id', 'uuid', (col) => col.references('cliente.id'))
    // C-Q06, C-Q15: exceção autorizada ao limite ou à restrição, sem mudar o cadastro.
    .addColumn('excecao', 'text')
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('conta_receber').dropColumn('cliente_id').dropColumn('excecao').execute();
  await db.schema.alterTable('pedido').dropColumn('cliente_id').dropColumn('pagamento_intencao').dropColumn('chave_publica').execute();
  await db.schema.dropTable('cliente_endereco').execute();
  await db.schema.dropTable('cliente').execute();
  await sql`delete from parametro where chave in ('horarios', 'cardapio_confirmacao_automatica', 'taxa_entrega_cardapio_centavos', 'telefone_restaurante')`.execute(db);
}
