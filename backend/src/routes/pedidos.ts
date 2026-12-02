import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/index.ts';
import {
  buscarPedido,
  criarPedido,
  historicoDoDia,
  mesas,
  mudarEtapa,
  parametro,
  pedidosEmAndamento,
  recusarPedido,
} from '../pedidos/pedidos.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const idSchema = z.object({ id: z.uuid() });
const etapaSchema = z.object({
  para: z.enum(['aguardando', 'preparo', 'pronto', 'entrega', 'concluido']),
  entregadorId: z.uuid().nullish(),
});

/** Pedidos e comandas (D-08, D-10, D-12). Cada ação confere a permissão no serviço. */
export function rotasPedidos(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };

  app.get('/pedidos/andamento', auth, async () => ({ pedidos: await pedidosEmAndamento(db) }));
  app.get('/pedidos/historico', auth, async () => ({ pedidos: await historicoDoDia(db) }));
  app.get('/pedidos/motivos-recusa', auth, async () => ({ motivos: await parametro<string[]>(db, 'motivos_recusa', []) }));
  app.get('/pedidos/:id', auth, async (request) => buscarPedido(db, idSchema.parse(request.params).id));

  // O serviço valida o corpo com `novoPedidoSchema`.
  app.post('/pedidos', auth, async (request, reply) => reply.code(201).send(await criarPedido(db, sessaoDe(request).ator, request.body as never)));

  app.post('/pedidos/:id/etapa', auth, async (request) => {
    const { para, entregadorId } = etapaSchema.parse(request.body);
    return mudarEtapa(db, sessaoDe(request).ator, idSchema.parse(request.params).id, para, { entregadorId });
  });

  app.post('/pedidos/:id/recusar', auth, async (request) => {
    const { motivo } = z.object({ motivo: z.string() }).parse(request.body);
    return recusarPedido(db, sessaoDe(request).ator, idSchema.parse(request.params).id, motivo);
  });

  app.get('/mesas', auth, async () => ({ mesas: await mesas(db) }));

  // Para escolher quem leva o delivery (C-07): só nome, das pessoas ativas com perfil de entregador.
  app.get('/entregadores', auth, async () => ({
    entregadores: await db.selectFrom('pessoa').select(['id', 'nome', 'apelido']).where('perfil', '=', 'entregador').where('ativo', '=', true).orderBy('nome').execute(),
  }));
}
