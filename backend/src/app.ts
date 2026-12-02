import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyServerOptions } from 'fastify';
import type { Db } from './db/index.ts';
import { rotasSaude } from './routes/saude.ts';

export interface AppDeps {
  db: Db;
  logger?: FastifyServerOptions['logger'];
}

/** Monta a API sem abrir porta; os testes usam `app.inject`. */
export function buildApp({ db, logger = false }: AppDeps) {
  const app = Fastify({
    logger,
    genReqId: () => randomUUID(),
    requestIdHeader: false,
  });

  app.addHook('onSend', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  app.setNotFoundHandler((_request, reply) => {
    reply.code(404).send({ erro: { codigo: 'nao_encontrado', mensagem: 'Rota não encontrada' } });
  });

  app.setErrorHandler((err: Error & { statusCode?: number; code?: string }, request, reply) => {
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    if (status >= 500) request.log.error({ err }, 'erro interno');
    // Erros internos não expõem detalhes; o request id liga a resposta ao log.
    const mensagem = status >= 500 ? 'Erro interno' : err.message;
    reply.code(status).send({ erro: { codigo: err.code ?? 'erro', mensagem } });
  });

  rotasSaude(app, db);
  return app;
}
