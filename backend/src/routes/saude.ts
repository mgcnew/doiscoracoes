import { sql } from 'kysely';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/index.ts';

/** Verificação de saúde usada pelo Docker e pelo monitoramento: a API responde e o banco também. */
export function rotasSaude(app: FastifyInstance, db: Db): void {
  // O Docker consulta a cada 10 s; só falhas aparecem no log.
  app.get('/saude', { logLevel: 'warn' }, async (request, reply) => {
    try {
      await sql`select 1`.execute(db);
      return { status: 'ok', banco: 'ok' };
    } catch (err) {
      request.log.error({ err }, 'banco indisponível');
      return reply.code(503).send({ status: 'erro', banco: 'indisponivel' });
    }
  });
}
