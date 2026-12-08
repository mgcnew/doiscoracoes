import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/index.ts';
import { chavePublicaPush, desinscrever, enviarTeste, inscrever, quantasInscricoes } from '../integracoes/push.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

/** AVI-001 (g): notificações do celular. A chave pública é aberta: o navegador precisa dela para inscrever. */
export function rotasPush(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  app.get('/push/chave', async () => ({ chave: chavePublicaPush() }));
  app.get('/push/situacao', auth, async (request) => ({ ligado: !!chavePublicaPush(), aparelhos: await quantasInscricoes(db, sessaoDe(request).ator) }));
  app.post('/push/inscricoes', auth, async (request, reply) => {
    await inscrever(db, sessaoDe(request).ator, request.body);
    return reply.code(204).send();
  });
  app.post('/push/inscricoes/remover', auth, async (request, reply) => {
    await desinscrever(db, sessaoDe(request).ator, (request.body as { endpoint?: unknown } | null)?.endpoint);
    return reply.code(204).send();
  });
  app.post('/push/teste', auth, async (request) => ({ enviados: await enviarTeste(db, sessaoDe(request).ator) }));
}
