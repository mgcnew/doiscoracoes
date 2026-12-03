import { sql, type Kysely } from 'kysely';

/**
 * Desempenho: índices para as buscas que crescem com o tempo. O PostgreSQL não indexa sozinho as
 * colunas de vínculo; aqui entram só as usadas para buscar (não as de "quem fez"), e as datas dos
 * filtros de período (faturamento, relatórios, repasses).
 */
const INDICES: Array<[nome: string, definicao: string]> = [
  // Financeiro: pagamentos e recebimentos de cada conta, e o extrato de cada conta financeira.
  ['conta_pagar_pagamento_conta_pagar_idx', 'conta_pagar_pagamento (conta_pagar_id)'],
  ['conta_pagar_pagamento_conta_idx', 'conta_pagar_pagamento (conta_id)'],
  ['conta_pagar_fornecedor_idx', 'conta_pagar (fornecedor_id)'],
  ['conta_pagar_compra_idx', 'conta_pagar (compra_id)'],
  ['conta_receber_recebimento_conta_receber_idx', 'conta_receber_recebimento (conta_receber_id)'],
  ['conta_receber_recebimento_conta_idx', 'conta_receber_recebimento (conta_id)'],
  ['conta_receber_cliente_idx', 'conta_receber (cliente_id)'],
  ['conta_receber_comanda_idx', 'conta_receber (comanda_id)'],
  ['conta_receber_pedido_idx', 'conta_receber (pedido_id)'],
  ['lancamento_conta_conta_idx', 'lancamento_conta (conta_id)'],
  ['saldo_informado_conta_idx', 'saldo_informado (conta_id, informado_em desc)'],
  ['conciliacao_item_conciliacao_idx', 'conciliacao_item (conciliacao_id)'],
  ['adiantamento_pessoa_idx', 'adiantamento (pessoa_id)'],
  ['repasse_funcionario_pessoa_idx', 'repasse_funcionario (pessoa_id)'],
  ['repasse_funcionario_lancado_idx', 'repasse_funcionario (lancado_em)'],
  // Pedidos: mesa, entregador, cliente e a data em que a venda entra no faturamento (REL-001).
  ['pedido_comanda_idx', 'pedido (comanda_id)'],
  ['pedido_periodo_entregador_idx', 'pedido (periodo_entregador_id)'],
  ['pedido_entregador_idx', 'pedido (entregador_id)'],
  ['pedido_cliente_idx', 'pedido (cliente_id)'],
  ['pedido_concluido_idx', 'pedido (concluido_em) where concluido_em is not null'],
  ['faturamento_ajuste_pedido_idx', 'faturamento_ajuste (pedido_id)'],
  ['devolucao_pedido_idx', 'devolucao (pedido_id)'],
  ['devolucao_comanda_idx', 'devolucao (comanda_id)'],
  ['impressao_pedido_idx', 'impressao (pedido_id)'],
  // Pagamentos: por data (recebimentos do período) e o que ficou com cada entregador.
  ['pagamento_ocorrido_idx', 'pagamento (ocorrido_em)'],
  ['pagamento_turno_idx', 'pagamento (turno_id)'],
  ['pagamento_entregador_idx', "pagamento (entregador_id) where destino = 'entregador'"],
  ['remuneracao_lancamento_periodo_idx', 'remuneracao_lancamento (periodo_id)'],
  ['remuneracao_lancamento_pedido_idx', 'remuneracao_lancamento (pedido_id)'],
  ['repasse_entregador_entregador_idx', 'repasse_entregador (entregador_id)'],
  ['turno_caixa_aberto_idx', 'turno_caixa (aberto_em)'],
  // Cadastros e compras.
  ['cliente_endereco_cliente_idx', 'cliente_endereco (cliente_id)'],
  ['compra_fornecedor_idx', 'compra (fornecedor_id)'],
  ['compra_item_compra_idx', 'compra_item (compra_id)'],
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const [nome, definicao] of INDICES) await sql.raw(`create index if not exists ${nome} on ${definicao}`).execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const [nome] of INDICES) await sql.raw(`drop index if exists ${nome}`).execute(db);
}
