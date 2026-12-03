import { sql, type Kysely } from 'kysely';

/**
 * Integrações (etapa 11b): taxa de entrega pela rota (EST-02, FIN-040), avisos pelo WhatsApp com
 * consentimento e registro de falhas (D-13) e dados do restaurante para o cupom não fiscal (C-Q09).
 * As chaves do Google e da Meta ficam no ambiente do servidor, nunca no banco.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // Valores de exemplo (seção 6 do Mestre: "a informar"); editáveis em Configurações.
  await sql`insert into parametro (chave, valor) values
    ('entrega_regra', ${JSON.stringify({ baseCentavos: 800, kmBase: 3, porKmCentavos: 150, maxKm: 8, origem: '' })}::jsonb),
    ('whatsapp_avisos', ${JSON.stringify({ confirmado: true, pronto: true, saiu: true, recusado: true, cancelado: true, alterado: true })}::jsonb),
    ('restaurante', ${JSON.stringify({ nome: 'Dois Corações Restaurante e Pizzaria', cnpj: '', endereco: '', telefone: '' })}::jsonb)
  on conflict do nothing`.execute(db);

  await db.schema
    .alterTable('pedido')
    // EST-02: distância da rota, quando a taxa veio do cálculo.
    .addColumn('distancia_metros', 'integer')
    .addColumn('taxa_entrega_motivo', 'text')
    // D-13: o cliente aceitou receber avisos deste pedido pelo WhatsApp.
    .addColumn('whatsapp_consentimento', 'boolean', (col) => col.notNull().defaultTo(false))
    .execute();

  await db.schema
    .createTable('notificacao')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('pedido_id', 'uuid', (col) => col.notNull().references('pedido.id'))
    .addColumn('evento', 'text', (col) => col.notNull().check(sql`evento in ('confirmado', 'pronto', 'saiu', 'recusado', 'cancelado', 'alterado')`))
    .addColumn('telefone', 'text', (col) => col.notNull())
    .addColumn('situacao', 'text', (col) => col.notNull().check(sql`situacao in ('pendente', 'enviada', 'falhou', 'desligada')`))
    .addColumn('tentativas', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('erro', 'text')
    .addColumn('mensagem_id', 'text')
    .addColumn('criada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('atualizada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  // Cada aviso sai uma vez por pedido; "alterado" pode sair a cada alteração.
  await sql`create unique index notificacao_pedido_evento_uk on notificacao (pedido_id, evento) where evento <> 'alterado'`.execute(db);

  // INT-003: comandas impressas na Celark do caixa. Uma fila: cada comanda sai uma vez, mesmo com
  // mais de um computador aberto na tela de impressão.
  await db.schema
    .createTable('impressao')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('pedido_id', 'uuid', (col) => col.notNull().references('pedido.id'))
    .addColumn('tipo', 'text', (col) => col.notNull().check(sql`tipo in ('novo', 'acrescimo', 'cancelamento', 'mudanca_mesa')`))
    // Retrato do que a cozinha precisa ler, no momento do evento.
    .addColumn('conteudo', 'jsonb', (col) => col.notNull())
    .addColumn('criada_em', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('impressa_em', 'timestamptz')
    .addColumn('impressa_por', 'uuid', (col) => col.references('pessoa.id'))
    .execute();
  await sql`create index impressao_pendente_idx on impressao (criada_em) where impressa_em is null`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('impressao').execute();
  await db.schema.dropTable('notificacao').execute();
  await db.schema.alterTable('pedido').dropColumn('distancia_metros').dropColumn('taxa_entrega_motivo').dropColumn('whatsapp_consentimento').execute();
  await sql`delete from parametro where chave in ('entrega_regra', 'whatsapp_avisos', 'restaurante')`.execute(db);
}
