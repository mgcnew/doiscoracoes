import { sql } from 'kysely';
import type { Db } from '../src/db/index.ts';
import { loadEnvFile } from 'node:process';

/** URL do banco de teste. Nunca usa DATABASE_URL, para não apagar o banco de desenvolvimento. */
export function testDatabaseUrl(): string {
  try {
    loadEnvFile(new URL('../.env', import.meta.url));
  } catch {
    // Sem .env: a variável pode vir do ambiente (CI).
  }
  // Os testes nunca chamam o Google nem a Meta de verdade, mesmo com as chaves no .env.
  for (const k of ['GOOGLE_MAPS_CHAVE', 'WHATSAPP_TOKEN', 'WHATSAPP_NUMERO_ID']) Reflect.deleteProperty(process.env, k);
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('Defina TEST_DATABASE_URL (veja backend/.env.example)');
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL precisa apontar para um banco terminado em _test');
  }
  return url;
}

/** Limites pequenos e explícitos, para os testes de bloqueio não dependerem do padrão. */
export const acessoTeste = { sessaoHoras: 12, tentativas: 3, bloqueioMinutos: 15 };

/** Apaga os dados de todas as tabelas, menos a auditoria (que não aceita apagar) e os parâmetros. */
export async function limparBanco(db: Db): Promise<void> {
  await sql`truncate whatsapp_resposta, whatsapp_bloqueio, whatsapp_saudacao, funcionario_documento, funcionario_ficha, aparelho_restaurante, faturamento_ajuste, impressao, notificacao, cliente_endereco, cliente, pendencia_fornecedor, movimento_estoque, compra_item, compra, item_estoque, fornecedor, adiantamento, repasse_funcionario, conciliacao_item, conciliacao_maquininha, lancamento_conta, conta_receber_recebimento, conta_receber, conta_pagar_pagamento, conta_pagar, saldo_informado, conta_financeira, remuneracao_lancamento, fundo_entregador, repasse_item, repasse_entregador, devolucao, pagamento, movimento_caixa, turno_caixa, pedido_evento, pedido_item, pedido, periodo_entregador, comanda, promocao_alvo, promocao, complemento_categoria, complemento_preco, complemento, variacao, produto, tamanho, categoria, pessoa_permissao, sessao, pessoa cascade`.execute(db);
  await sql`update contador set valor = 1000 where nome = 'pedido'`.execute(db);
  await sql`delete from parametro where chave in ('rede_restaurante_exigir', 'whatsapp_mensagens', 'whatsapp_estado')`.execute(db);
}
