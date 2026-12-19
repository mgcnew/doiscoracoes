import { sql } from 'kysely';
import { horaLocal } from '../catalogo/preco.ts';
import { inicioDoDia, somarDias } from '../relatorios/vendas.ts';
import { disponiveisParaEntrega } from '../acesso/escala.ts';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/index.ts';
import { ouvirPedidos } from '../pedidos/avisos.ts';
import { urlDaFoto } from '../arquivos/fotos.ts';
import {
  acrescentarItens,
  alterarClienteDoPedido,
  alterarEndereco,
  alterarObservacao,
  buscarPedido,
  cancelarItem,
  cancelarPedido,
  criarPedido,
  historicoDoDia,
  mudarEtapa,
  parametro,
  pedidosEmAndamento,
  recusarPedido,
  transferirItem,
  transferirMesa,
  trocarCanal,
} from '../pedidos/pedidos.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';
import { pode } from '../acesso/permissoes.ts';
import { semPermissao } from '../erros.ts';
import { mapaDoSalao, pedirContaDaMesa } from '../mesas/salao.ts';

const idSchema = z.object({ id: z.uuid() });
const etapaSchema = z.object({
  para: z.enum(['aguardando', 'preparo', 'pronto', 'entrega', 'concluido']),
  entregadorId: z.uuid().nullish(),
  /** ENT-003: nova taxa cobrada do cliente na nova saída, em centavos. */
  novaTaxa: z.number().int().min(0).nullish(),
  /** INT-005: o PDV da loja imprime o cupom do despacho na própria bobina. */
  cupomAqui: z.boolean().optional(),
});

/** Pedidos e comandas (D-08, D-10, D-12). Cada ação confere a permissão no serviço. */
export function rotasPedidos(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };

  app.get('/pedidos/andamento', auth, async () => ({ pedidos: await pedidosEmAndamento(db) }));
  app.get('/pedidos/historico', auth, async request => {
    const { data = horaLocal(new Date()).data } = z.object({ data: z.iso.date().optional() }).parse(request.query);
    const inicio = inicioDoDia(data);
    const [pedidos, total] = await Promise.all([
      historicoDoDia(db, inicio),
      db.selectFrom('pedido').select(eb => eb.fn.countAll<number>().as('n'))
        .where('criado_em', '>=', inicio).where('criado_em', '<', inicioDoDia(somarDias(data, 1))).executeTakeFirstOrThrow(),
    ]);
    return { pedidos, totalNoDia: Number(total.n) };
  });
  app.get('/pedidos/motivos-recusa', auth, async () => ({ motivos: await parametro<string[]>(db, 'motivos_recusa', []) }));
  app.get('/pedidos/:id', auth, async (request) => buscarPedido(db, idSchema.parse(request.params).id));

  // O serviço valida o corpo com `novoPedidoSchema`.
  app.post('/pedidos', auth, async (request, reply) => reply.code(201).send(await criarPedido(db, sessaoDe(request).ator, request.body as never)));

  app.post('/pedidos/:id/etapa', auth, async (request) => {
    const { para, entregadorId, novaTaxa, cupomAqui } = etapaSchema.parse(request.body);
    return mudarEtapa(db, sessaoDe(request).ator, idSchema.parse(request.params).id, para, { entregadorId, novaTaxa, cupomAqui });
  });

  app.post('/pedidos/:id/recusar', auth, async (request) => {
    const { motivo } = z.object({ motivo: z.string() }).parse(request.body);
    return recusarPedido(db, sessaoDe(request).ator, idSchema.parse(request.params).id, motivo);
  });

  app.post('/pedidos/:id/cancelar', auth, async (request) => {
    const { motivo } = z.object({ motivo: z.string() }).parse(request.body);
    return cancelarPedido(db, sessaoDe(request).ator, idSchema.parse(request.params).id, motivo);
  });

  app.post('/pedidos/:id/itens/:itemId/cancelar', auth, async (request) => {
    const { itemId } = z.object({ itemId: z.uuid() }).parse(request.params);
    const { quantidade, motivo } = z.object({ quantidade: z.number(), motivo: z.string() }).parse(request.body);
    return cancelarItem(db, sessaoDe(request).ator, idSchema.parse(request.params).id, itemId, quantidade, motivo);
  });

  // PED-002: tipo do pedido, cliente e pagamento combinado, observação de um item.
  app.put('/pedidos/:id/canal', auth, async (request) => trocarCanal(db, sessaoDe(request).ator, idSchema.parse(request.params).id, request.body as never));
  app.put('/pedidos/:id/cliente', auth, async (request) => alterarClienteDoPedido(db, sessaoDe(request).ator, idSchema.parse(request.params).id, request.body as never));
  app.put('/pedidos/:id/itens/:itemId/observacao', auth, async (request) => {
    const { itemId } = z.object({ itemId: z.uuid() }).parse(request.params);
    const { observacao } = z.object({ observacao: z.string().nullable() }).parse(request.body);
    return alterarObservacao(db, sessaoDe(request).ator, idSchema.parse(request.params).id, itemId, observacao);
  });
  app.put('/pedidos/:id/endereco', auth, async (request) => alterarEndereco(db, sessaoDe(request).ator, idSchema.parse(request.params).id, request.body as never));
  app.post('/pedidos/:id/itens', auth, async (request) => {
    const { itens } = z.object({ itens: z.array(z.unknown()) }).parse(request.body);
    return acrescentarItens(db, sessaoDe(request).ator, idSchema.parse(request.params).id, itens as never);
  });

  app.post('/pedidos/:id/itens/:itemId/transferir', auth, async (request) => {
    const { itemId } = z.object({ itemId: z.uuid() }).parse(request.params);
    const { quantidade, paraMesa } = z.object({ quantidade: z.number(), paraMesa: z.number().int() }).parse(request.body);
    return transferirItem(db, sessaoDe(request).ator, idSchema.parse(request.params).id, itemId, quantidade, paraMesa);
  });

  app.get('/mesas', auth, async () => ({ mesas: await mapaDoSalao(db) }));

  app.post('/mesas/:mesa/pediu-conta', auth, async (request, reply) => {
    const { mesa } = z.object({ mesa: z.coerce.number().int() }).parse(request.params);
    // INT-005: o PDV da loja imprime a pré-conta na própria bobina; o conteúdo volta na resposta.
    const { imprimirAqui } = z.object({ imprimirAqui: z.boolean().default(false) }).parse(request.body ?? {});
    const preConta = await pedirContaDaMesa(db, sessaoDe(request).ator, mesa, { imprimirAqui });
    return imprimirAqui ? { preConta } : reply.code(204).send();
  });

  app.post('/mesas/:mesa/transferir', auth, async (request) => {
    const { mesa } = z.object({ mesa: z.coerce.number().int() }).parse(request.params);
    const { paraMesa, motivo } = z.object({ paraMesa: z.number().int(), motivo: z.string() }).parse(request.body);
    return { mesas: await transferirMesa(db, sessaoDe(request).ator, mesa, paraMesa, motivo) };
  });

  /**
   * Avisos ao vivo (SSE): uma linha "pedidos" a cada mudança, para a tela reler (D-08).
   * Lido com fetch, porque o EventSource do navegador não manda o cabeçalho da sessão.
   */
  app.get('/eventos/pedidos', auth, async (request, reply) => {
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'x-request-id': request.id });
    res.write('event: pronto\ndata: ok\n\n');
    const parar = ouvirPedidos(() => res.write('event: pedidos\ndata: mudou\n\n'));
    // Comentário a cada 25 s: mantém a conexão aberta em proxies que fecham conexões paradas.
    const pulso = setInterval(() => res.write(': pulso\n\n'), 25_000);
    request.raw.on('close', () => {
      clearInterval(pulso);
      parar();
    });
  });

  app.get('/entregadores', auth, async () => entregadoresParaDespacho(db));

  // C-Q14: para quem lança consumo de funcionário, só os nomes de quem trabalha (sem os proprietários e sem quem lança).
  app.get('/consumo/funcionarios', auth, async (request) => {
    const a = sessaoDe(request).ator;
    if (!pode(a, 'ped_desc')) throw semPermissao('Você não tem permissão para lançar consumo de funcionário');
    return {
      funcionarios: await db.selectFrom('pessoa').select(['id', 'nome']).where('ativo', '=', true).where('perfil', '!=', 'proprietario').where('id', '!=', a.id).orderBy('nome').execute(),
    };
  });
}

export async function entregadoresParaDespacho(db: Db) {
  const agora = new Date();
  const turno = await db.selectFrom('turno_caixa').select('aberto_em').where('fechado_em', 'is', null)
    .orderBy('aberto_em', 'desc').executeTakeFirst();
  // A auditoria preserva cada saída, mesmo quando o pedido volta e sai outra vez.
  const [ativos, rua, saidas] = await Promise.all([
    disponiveisParaEntrega(db, agora),
    db.selectFrom('pedido').select('entregador_id').where('etapa', '=', 'entrega').execute(),
    db.selectFrom('auditoria').select(sql<string>`depois->>'entregador'`.as('id'))
      .where('ocorrido_em', '>=', turno?.aberto_em ?? inicioDoDia(horaLocal(agora).data))
      .where(eb => eb.or([
        eb.and([eb('acao', '=', 'pedido.etapa'), sql<boolean>`depois->>'etapa' = 'entrega'`]),
        eb('acao', '=', 'entrega.trocar_entregador'),
      ])).execute(),
  ]);
  return { entregadores: ativos.map(e => ({
    ...e, foto: urlDaFoto(e.foto), naRua: rua.filter(p => p.entregador_id === e.id).length,
    saidas: saidas.filter(p => p.id === e.id).length,
  })) };
}
