import type { FastifyInstance } from 'fastify';
import { definirCaixa, definirEstoque, definirPagamento, definirSalao, definirServico, parametrosGerais } from '../configuracoes/parametros.ts';
import type { Db } from '../db/index.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

/** Parâmetros da seção 6 sem rota própria (CFG-001): taxa de serviço, caixa e salão. */
export function rotasConfiguracoes(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;

  app.get('/configuracoes/parametros', auth, async () => parametrosGerais(db));
  for (const [rota, definir] of [
    ['/configuracoes/servico', definirServico],
    ['/configuracoes/caixa', definirCaixa],
    ['/configuracoes/salao', definirSalao],
    ['/configuracoes/pagamento', definirPagamento],
    ['/configuracoes/estoque', definirEstoque],
  ] as const) {
    app.put(rota, auth, async (request, reply) => {
      await definir(db, ator(request), request.body);
      return reply.code(204).send();
    });
  }
}
