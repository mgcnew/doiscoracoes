import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/index.ts';
import {
  buscarConta,
  confirmarDevolucao,
  contaDoPedido,
  darDesconto,
  fecharComanda,
  pedirDevolucao,
  receberPagamento,
  removerServico,
  reverterPagamento,
  tirarDesconto,
} from '../pagamentos/pagamentos.ts';
import { montarCupom } from '../integracoes/cupom.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const idSchema = z.object({ id: z.uuid() });
const contaSchema = z.object({ tipo: z.enum(['comanda', 'pedido']), id: z.uuid() });
const motivoSchema = z.object({ motivo: z.string() });

/** Conta, pagamentos e devoluções. Cada serviço confere a permissão e valida o corpo. */
export function rotasPagamentos(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;

  app.get('/contas/por-pedido/:numero', auth, async (request) => contaDoPedido(db, z.object({ numero: z.coerce.number().int() }).parse(request.params).numero));
  app.get('/contas/:tipo/:id', auth, async (request) => buscarConta(db, contaSchema.parse(request.params)));
  app.get('/contas/:tipo/:id/cupom', auth, async (request) => ({ cupom: await montarCupom(db, contaSchema.parse(request.params)) }));
  app.post('/contas/:tipo/:id/pagamentos', auth, async (request, reply) =>
    reply.code(201).send(await receberPagamento(db, ator(request), contaSchema.parse(request.params), request.body as never)),
  );
  app.post('/contas/:tipo/:id/remover-servico', auth, async (request) =>
    removerServico(db, ator(request), contaSchema.parse(request.params), motivoSchema.parse(request.body).motivo),
  );
  // PRC-005: desconto na conta toda, no Receber pagamento.
  app.put('/contas/:tipo/:id/desconto', auth, async (request) => darDesconto(db, ator(request), contaSchema.parse(request.params), request.body as never));
  app.delete('/contas/:tipo/:id/desconto', auth, async (request) => tirarDesconto(db, ator(request), contaSchema.parse(request.params)));
  app.post('/contas/comanda/:id/fechar', auth, async (request) => fecharComanda(db, ator(request), idSchema.parse(request.params).id));
  app.post('/contas/:tipo/:id/devolucoes', auth, async (request, reply) =>
    reply.code(201).send(await pedirDevolucao(db, ator(request), contaSchema.parse(request.params), request.body as never)),
  );
  app.post('/pagamentos/:id/reverter', auth, async (request) => reverterPagamento(db, ator(request), idSchema.parse(request.params).id, motivoSchema.parse(request.body).motivo));
  app.post('/devolucoes/:id/confirmar', auth, async (request) => confirmarDevolucao(db, ator(request), idSchema.parse(request.params).id));
}
