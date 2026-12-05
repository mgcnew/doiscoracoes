import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { atenderChamado, avisosDasMesas, chamarNaMesa, codigosDasMesas, mesaPublica, pedirPelaMesa, trocarCodigo } from '../mesas/mesaQr.ts';
import type { Db } from '../db/index.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const codigoSchema = z.object({ codigo: z.string().min(1).max(60) });

/**
 * QR Code na mesa (MES-001). As rotas `/publico/mesas/:codigo` são do celular do cliente, sem
 * login; o código secreto da mesa é a chave. As outras são da equipe.
 */
export function rotasMesas(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;

  app.get('/publico/mesas/:codigo', async (request) => mesaPublica(db, codigoSchema.parse(request.params).codigo));
  app.post('/publico/mesas/:codigo/pedidos', async (request, reply) => reply.code(201).send(await pedirPelaMesa(db, codigoSchema.parse(request.params).codigo, request.body as never)));
  app.post('/publico/mesas/:codigo/chamar', async (request) => ({
    chamados: await chamarNaMesa(db, codigoSchema.parse(request.params).codigo, z.object({ tipo: z.enum(['garcom', 'conta']) }).parse(request.body).tipo),
  }));

  app.get('/mesas/avisos', auth, async (request) => avisosDasMesas(db, ator(request)));
  app.post('/mesas/chamados/:id/atender', auth, async (request, reply) => {
    await atenderChamado(db, ator(request), z.object({ id: z.uuid() }).parse(request.params).id);
    return reply.code(204).send();
  });
  app.get('/configuracoes/mesas/qr', auth, async (request) => ({ mesas: await codigosDasMesas(db, ator(request)) }));
  app.post('/configuracoes/mesas/:mesa/qr', auth, async (request) => trocarCodigo(db, ator(request), z.object({ mesa: z.coerce.number().int() }).parse(request.params).mesa));
}
