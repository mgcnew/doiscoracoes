import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/index.ts';
import {
  ajustarRemuneracao,
  concluirEntrega,
  devolverFundo,
  entregarFundo,
  encerrarPeriodo,
  iniciarPeriodo,
  minhasEntregas,
  pagarRemuneracao,
  periodosDoEntregador,
  receberRepasse,
  situacaoDasEntregas,
  trocarEntregador,
  voltouSemEntregar,
} from '../entregas/entregas.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const idSchema = z.object({ id: z.uuid() });

/** Entregas, período e acerto do entregador. Cada serviço confere a permissão e valida o corpo. */
export function rotasEntregas(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;

  app.get('/entregas', auth, async (request) => situacaoDasEntregas(db, ator(request)));
  app.get('/entregas/minhas', auth, async (request) => minhasEntregas(db, ator(request)));
  // ENT-003: voltou sem entregar e outro entregador assume.
  app.post('/entregas/pedidos/:id/voltou', auth, async (request) => voltouSemEntregar(db, ator(request), idSchema.parse(request.params).id, (request.body ?? {}) as never));
  app.post('/entregas/pedidos/:id/entregador', auth, async (request) => trocarEntregador(db, ator(request), idSchema.parse(request.params).id, (request.body ?? {}) as never));
  app.post('/entregas/pedidos/:id/concluir', auth, async (request) => concluirEntrega(db, ator(request), idSchema.parse(request.params).id, (request.body ?? {}) as never));
  app.post('/entregadores/:id/periodo', auth, async (request, reply) => {
    const { ciente } = z.object({ ciente: z.boolean().default(false) }).parse(request.body ?? {});
    return reply.code(201).send(await iniciarPeriodo(db, ator(request), idSchema.parse(request.params).id, ciente));
  });
  app.post('/entregadores/:id/repasses', auth, async (request, reply) =>
    reply.code(201).send(await receberRepasse(db, ator(request), idSchema.parse(request.params).id, request.body as never)),
  );
  app.post('/entregadores/:id/fundo', auth, async (request, reply) =>
    reply.code(201).send(await entregarFundo(db, ator(request), idSchema.parse(request.params).id, request.body as never)),
  );
  app.post('/entregadores/:id/fundo/devolucao', auth, async (request, reply) =>
    reply.code(201).send(await devolverFundo(db, ator(request), idSchema.parse(request.params).id, request.body as never)),
  );
  app.get('/entregadores/:id/periodos', auth, async (request) => ({ periodos: await periodosDoEntregador(db, ator(request), idSchema.parse(request.params).id) }));
  app.post('/periodos/:id/encerrar', auth, async (request) => {
    const { justificativa } = z.object({ justificativa: z.string().nullish() }).parse(request.body ?? {});
    return encerrarPeriodo(db, ator(request), idSchema.parse(request.params).id, justificativa);
  });
  app.post('/periodos/:id/remuneracao', auth, async (request, reply) =>
    reply.code(201).send(await pagarRemuneracao(db, ator(request), idSchema.parse(request.params).id, request.body as never)),
  );
  app.post('/periodos/:id/ajustes', auth, async (request, reply) =>
    reply.code(201).send(await ajustarRemuneracao(db, ator(request), idSchema.parse(request.params).id, request.body as never)),
  );
}
