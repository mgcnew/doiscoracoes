import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import {
  comprarNaHora,
  contarEstoque,
  criarFornecedor,
  criarItemEstoque,
  definirMinimo,
  definirValidade,
  detalharCompra,
  listarEstoque,
  listarFornecedores,
  receberCompra,
  registrarCompra,
  registrarPerda,
  resolverPendenciaFornecedor,
} from '../compras/compras.ts';
import type { Db } from '../db/index.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';
import { controlarNoEstoque, produtosSemControle } from '../estoque/itens.ts';

const idSchema = z.object({ id: z.uuid() });

/** Compras, fornecedores e estoque (etapa 10). Cada serviço confere a permissão e valida o corpo. */
export function rotasCompras(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;
  const id = (request: { params: unknown }) => idSchema.parse(request.params).id;

  app.get('/fornecedores', auth, async (request) => ({ fornecedores: await listarFornecedores(db, ator(request)) }));
  app.post('/fornecedores', auth, async (request, reply) => reply.code(201).send(await criarFornecedor(db, ator(request), request.body as never)));
  app.post('/fornecedores/pendencias/:id/resolver', auth, async (request, reply) => {
    await resolverPendenciaFornecedor(db, ator(request), id(request), request.body as never);
    return reply.code(204).send();
  });

  app.post('/compras', auth, async (request, reply) => reply.code(201).send(await registrarCompra(db, ator(request), request.body as never)));
  app.get('/compras/:id', auth, async (request) => detalharCompra(db, ator(request), id(request)));
  app.post('/compras/:id/recebimento', auth, async (request) => receberCompra(db, ator(request), id(request), request.body as never));
  app.post('/compras/na-hora', auth, async (request, reply) => {
    await comprarNaHora(db, ator(request), request.body as never);
    return reply.code(204).send();
  });

  app.get('/estoque', auth, async (request) => ({ itens: await listarEstoque(db, ator(request)) }));
  // EST-002: produtos de revenda ainda sem controle, e ligar vários de uma vez.
  app.get('/estoque/do-cardapio', auth, async () => ({ produtos: await produtosSemControle(db) }));
  app.post('/estoque/do-cardapio', auth, async (request) =>
    controlarNoEstoque(db, ator(request), z.object({ produtos: z.array(z.uuid()).max(200) }).parse(request.body).produtos),
  );
  app.post('/estoque', auth, async (request, reply) => reply.code(201).send(await criarItemEstoque(db, ator(request), request.body as never)));
  app.put('/estoque/:id/validade', auth, async (request) => definirValidade(db, ator(request), id(request), z.object({ validade: z.string().nullable() }).parse(request.body).validade));
  app.put('/estoque/:id/minimo', auth, async (request) => definirMinimo(db, ator(request), id(request), z.object({ minimo: z.number() }).parse(request.body).minimo));
  app.post('/estoque/:id/contagens', auth, async (request) => {
    const b = z.object({ contado: z.number(), observacao: z.string().nullish() }).parse(request.body);
    return contarEstoque(db, ator(request), id(request), b.contado, b.observacao);
  });
  app.post('/estoque/:id/perdas', auth, async (request) => {
    const b = z.object({ quantidade: z.number(), motivo: z.string() }).parse(request.body);
    return registrarPerda(db, ator(request), id(request), b.quantidade, b.motivo);
  });
}
