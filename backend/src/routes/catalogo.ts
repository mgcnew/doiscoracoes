import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import {
  CANAIS,
  alterarProduto,
  calcularItem,
  criarCategoria,
  criarComplemento,
  criarProduto,
  criarPromocao,
  criarTamanho,
  definirDisponivel,
  definirEstadoPromocao,
  definirPrecos,
  listarPromocoes,
  montarCatalogo, alterarPromocao, encerrarPromocao, excluirPromocao } from '../catalogo/catalogo.ts';
import type { Db } from '../db/index.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';
import { alterarCategoria, alterarComplemento, alterarTamanho, definirDisponivelComplemento, definirTamanhosDaCategoria, estruturaDoCatalogo } from '../catalogo/estrutura.ts';

const idSchema = z.object({ id: z.uuid() });
const canalSchema = z.object({ canal: z.enum(CANAIS).default('salao') });

/**
 * Catálogo único (D-02). Ler e calcular preço: qualquer pessoa com sessão. Mudar produtos,
 * preços e promoções: `pr_preco`; ligar e desligar no cardápio: `pr_disp`. O serviço confere.
 */
export function rotasCatalogo(app: FastifyInstance, db: Db): void {
  // O corpo vai cru (`as never`) porque cada serviço valida com o próprio schema Zod.
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;

  app.get('/catalogo', auth, async (request) => {
    const { canal } = canalSchema.parse(request.query);
    return montarCatalogo(db, { canal, instante: new Date() });
  });

  app.post('/catalogo/preco', auth, async (request) => calcularItem(db, request.body as never));

  // Estrutura para a tela de Produtos: categorias, tamanhos, bordas e adicionais (inclusive desativados).
  app.get('/catalogo/estrutura', auth, async () => estruturaDoCatalogo(db));
  app.patch('/categorias/:id', auth, async (request) => alterarCategoria(db, ator(request), idSchema.parse(request.params).id, request.body));
  // CAT-001: os tamanhos que a categoria usa.
  app.put('/categorias/:id/tamanhos', auth, async (request, reply) => {
    await definirTamanhosDaCategoria(db, ator(request), idSchema.parse(request.params).id, request.body);
    return reply.code(204).send();
  });
  app.patch('/tamanhos/:id', auth, async (request) => alterarTamanho(db, ator(request), idSchema.parse(request.params).id, request.body));
  app.put('/complementos/:id', auth, async (request, reply) => {
    await alterarComplemento(db, ator(request), idSchema.parse(request.params).id, request.body);
    return reply.code(204).send();
  });
  app.post('/complementos/:id/disponibilidade', auth, async (request, reply) => {
    const { disponivel } = z.object({ disponivel: z.boolean() }).parse(request.body);
    await definirDisponivelComplemento(db, ator(request), idSchema.parse(request.params).id, disponivel);
    return reply.code(204).send();
  });
  app.post('/categorias', auth, async (request, reply) => reply.code(201).send(await criarCategoria(db, ator(request), request.body as never)));
  app.post('/tamanhos', auth, async (request, reply) => reply.code(201).send(await criarTamanho(db, ator(request), request.body as never)));
  app.post('/complementos', auth, async (request, reply) => reply.code(201).send(await criarComplemento(db, ator(request), request.body as never)));

  app.post('/produtos', auth, async (request, reply) => reply.code(201).send(await criarProduto(db, ator(request), request.body as never)));
  app.patch('/produtos/:id', auth, async (request) => alterarProduto(db, ator(request), idSchema.parse(request.params).id, request.body as never));
  app.put('/produtos/:id/precos', auth, async (request) => definirPrecos(db, ator(request), idSchema.parse(request.params).id, request.body as never));
  app.post('/produtos/:id/disponibilidade', auth, async (request) => {
    const { disponivel, variacaoId } = z.object({ disponivel: z.boolean(), variacaoId: z.uuid().optional() }).parse(request.body);
    return definirDisponivel(db, ator(request), idSchema.parse(request.params).id, disponivel, variacaoId);
  });

  app.get('/promocoes', auth, async () => ({ promocoes: await listarPromocoes(db) }));
  app.post('/promocoes', auth, async (request, reply) => reply.code(201).send(await criarPromocao(db, ator(request), request.body as never)));
  // PRC-004: editar, encerrar agora e excluir (só rascunho ou nunca usada em pedido).
  app.put('/promocoes/:id', auth, async (request) => alterarPromocao(db, ator(request), idSchema.parse(request.params).id, request.body as never));
  app.post('/promocoes/:id/encerrar', auth, async (request) => encerrarPromocao(db, ator(request), idSchema.parse(request.params).id));
  app.delete('/promocoes/:id', auth, async (request, reply) => {
    await excluirPromocao(db, ator(request), idSchema.parse(request.params).id);
    return reply.code(204).send();
  });
  app.post('/promocoes/:id/estado', auth, async (request) => {
    const { estado } = z.object({ estado: z.enum(['ativa', 'pausada']) }).parse(request.body);
    return definirEstadoPromocao(db, ator(request), idSchema.parse(request.params).id, estado);
  });
}
