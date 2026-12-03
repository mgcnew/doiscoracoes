import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/index.ts';
import { painel, relatorioCaixa, relatorioEntregadores, relatorioServico, relatorioVendas } from '../relatorios/relatorios.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const periodo = z.object({ de: z.string(), ate: z.string() });

/** Painel (Início) e relatórios (etapa 12). Cada serviço confere a permissão (REL-004). */
export function rotasRelatorios(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;

  app.get('/painel', auth, async (request) => painel(db, ator(request), z.object({ periodo: z.enum(['hoje', 'ontem', 'semana', 'mes']).default('hoje') }).parse(request.query).periodo));
  app.get('/relatorios/vendas', auth, async (request) =>
    relatorioVendas(db, ator(request), periodo.extend({ agrupar: z.enum(['dia', 'semana']).default('dia') }).parse(request.query)),
  );
  app.get('/relatorios/caixa', auth, async (request) => relatorioCaixa(db, ator(request), periodo.parse(request.query)));
  app.get('/relatorios/entregadores', auth, async (request) => relatorioEntregadores(db, ator(request), periodo.parse(request.query)));
  app.get('/relatorios/servico', auth, async (request) => relatorioServico(db, ator(request), periodo.parse(request.query)));
}
