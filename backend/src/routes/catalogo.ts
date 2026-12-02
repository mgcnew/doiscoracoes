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
  montarCatalogo,
} from '../catalogo/catalogo.ts';
import type { Db } from '../db/index.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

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

  app.post('/categorias', auth, async (request, reply) => reply.code(201).send(await criarCategoria(db, ator(request), request.body as never)));
  app.post('/tamanhos', auth, async (request, reply) => reply.code(201).send(await criarTamanho(db, ator(request), request.body as never)));
  app.post('/complementos', auth, async (request, reply) => reply.code(201).send(await criarComplemento(db, ator(request), request.body as never)));

  app.post('/produtos', auth, async (request, reply) => reply.code(201).send(await criarProduto(db, ator(request), request.body as never)));
  app.patch('/produtos/:id', auth, async (request) => alterarProduto(db, ator(request), idSchema.parse(request.params).id, request.body as never));
  app.put('/produtos/:id/precos', auth, async (request) => definirPrecos(db, ator(request), idSchema.parse(request.params).id, request.body as never));
  app.post('/produtos/:id/disponibilidade', auth, async (request) => {
    const { disponivel } = z.object({ disponivel: z.boolean() }).parse(request.body);
    return definirDisponivel(db, ator(request), idSchema.parse(request.params).id, disponivel);
  });

  app.get('/promocoes', auth, async () => ({ promocoes: await listarPromocoes(db) }));
  app.post('/promocoes', auth, async (request, reply) => reply.code(201).send(await criarPromocao(db, ator(request), request.body as never)));
  app.post('/promocoes/:id/estado', auth, async (request) => {
    const { estado } = z.object({ estado: z.enum(['ativa', 'pausada']) }).parse(request.body);
    return definirEstadoPromocao(db, ator(request), idSchema.parse(request.params).id, estado);
  });
}
