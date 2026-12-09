import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { acompanhar, cardapioPublico, criarPedidoDoCardapio, definirConfirmacaoAutomatica, definirHorarios, horarios } from '../cardapio/cardapio.ts';
import { parametro } from '../pedidos/pedidos.ts';
import { situacaoDoHorario } from '../cardapio/horarios.ts';
import { fidelidadeNaFicha, fidelidadePelasChaves } from '../fidelidade/fidelidade.ts';
import { adicionarEndereco, alterarCliente, alterarEnderecoDoCliente, removerEnderecoDoCliente, cadastrarCliente, clienteDoTelefone, definirCredito, paginaDeClientes, bloquearCliente } from '../clientes/clientes.ts';
import type { Db } from '../db/index.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const idSchema = z.object({ id: z.uuid() });

/**
 * Cardápio do cliente (sem login, FIN-034), horários e clientes. As rotas `/publico` só leem o
 * cardápio, criam o pedido e mostram a etapa pela chave que o aparelho do cliente gerou.
 */
export function rotasCardapio(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;

  app.get('/publico/cardapio', async (request) => {
    const { canal } = z.object({ canal: z.enum(['retirada', 'delivery']).default('delivery') }).parse(request.query);
    return cardapioPublico(db, canal);
  });
  app.post('/publico/pedidos', async (request, reply) => reply.code(201).send(await criarPedidoDoCardapio(db, request.body as never)));
  // FID-001: selos, adesivos e troféus de quem tem a chave de um pedido.
  app.post('/publico/fidelidade', async (request) => fidelidadePelasChaves(db, request.body));
  app.get('/publico/pedidos/:chave', async (request) => acompanhar(db, z.object({ chave: z.string().min(16).max(100) }).parse(request.params).chave));

  app.get('/configuracoes/horarios', auth, async () => {
    const h = await horarios(db);
    return { horarios: h, agora: situacaoDoHorario(h, new Date()), confirmacaoAutomatica: await parametro(db, 'cardapio_confirmacao_automatica', false) };
  });
  app.put('/configuracoes/cardapio', auth, async (request, reply) => {
    await definirConfirmacaoAutomatica(db, ator(request), z.object({ confirmacaoAutomatica: z.boolean() }).parse(request.body).confirmacaoAutomatica);
    return reply.code(204).send();
  });
  app.put('/configuracoes/horarios', auth, async (request) => ({ horarios: await definirHorarios(db, ator(request), request.body) }));

  app.get('/clientes', auth, async (request) => {
    const q = z.object({ busca: z.string().optional(), offset: z.coerce.number().int().min(0).default(0), limite: z.coerce.number().int().min(1).max(100).default(50) }).parse(request.query);
    return paginaDeClientes(db, ator(request), q.busca, q.offset, q.limite);
  });
  app.post('/clientes', auth, async (request, reply) => reply.code(201).send(await cadastrarCliente(db, ator(request), request.body as never)));
  // Novo pedido (CLI-001): o cliente deste telefone, com endereços e fiado.
  app.get('/clientes/:id/fidelidade', auth, async (request) => fidelidadeNaFicha(db, ator(request), z.object({ id: z.uuid() }).parse(request.params).id));
  app.get('/clientes/por-telefone', auth, async (request) => ({ cliente: await clienteDoTelefone(db, ator(request), z.object({ telefone: z.string() }).parse(request.query).telefone) }));
  app.patch('/clientes/:id', auth, async (request, reply) => {
    await alterarCliente(db, ator(request), idSchema.parse(request.params).id, request.body);
    return reply.code(204).send();
  });
  const enderecoParams = z.object({ id: z.uuid(), enderecoId: z.uuid() });
  app.put('/clientes/:id/enderecos/:enderecoId', auth, async (request, reply) => {
    const p = enderecoParams.parse(request.params);
    await alterarEnderecoDoCliente(db, ator(request), p.id, p.enderecoId, request.body);
    return reply.code(204).send();
  });
  app.delete('/clientes/:id/enderecos/:enderecoId', auth, async (request, reply) => {
    const p = enderecoParams.parse(request.params);
    await removerEnderecoDoCliente(db, ator(request), p.id, p.enderecoId);
    return reply.code(204).send();
  });
  app.put('/clientes/:id/bloqueio', auth, async (request, reply) => {
    await bloquearCliente(db, ator(request), z.object({ id: z.uuid() }).parse(request.params).id, z.object({ motivo: z.string() }).parse(request.body).motivo);
    return reply.code(204).send();
  });
  app.delete('/clientes/:id/bloqueio', auth, async (request, reply) => {
    await bloquearCliente(db, ator(request), z.object({ id: z.uuid() }).parse(request.params).id, null);
    return reply.code(204).send();
  });
  app.put('/clientes/:id/credito', auth, async (request, reply) => {
    await definirCredito(db, ator(request), idSchema.parse(request.params).id, request.body as never);
    return reply.code(204).send();
  });
  app.post('/clientes/:id/enderecos', auth, async (request, reply) => {
    await adicionarEndereco(db, ator(request), idSchema.parse(request.params).id, request.body as never);
    return reply.code(204).send();
  });
}
