import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/index.ts';
import { painel, painelVendas, relatorioCaixa, relatorioEntregadores, relatorioServico, relatorioVendas } from '../relatorios/relatorios.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';
import { ocultarAvisos } from '../relatorios/avisosOcultos.ts';
import { entregasDetalhadas, vendasDetalhadas } from '../relatorios/detalhes.ts';
import { caixaDoRelatorio } from '../caixa/caixa.ts';
import { listarLogs } from '../relatorios/logs.ts';

const periodo = z.object({ de: z.string(), ate: z.string() });

/** Painel (Início) e relatórios (etapa 12). Cada serviço confere a permissão (REL-004). */
export function rotasRelatorios(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;

  app.get('/painel', auth, async (request) => {
    const q = z.object({ periodo: z.enum(['hoje', 'ontem', 'semana', 'mes', 'outro']).default('hoje'), de: z.string().optional(), ate: z.string().optional() }).parse(request.query);
    // "Outras datas": de e ate (AAAA-MM-DD), conferidos na janela.
    return painel(db, ator(request), q.periodo, new Date(), q.periodo === 'outro' ? { de: q.de ?? '', ate: q.ate ?? '' } : undefined);
  });
  // AVI-002: limpar, adiar ou mostrar de novo os avisos do sino; de cada pessoa.
  app.put('/avisos/ocultos', auth, async (request) => ({ ocultos: await ocultarAvisos(db, ator(request), request.body) }));
  // Trocar de período ou escolher outras datas: só as vendas, sem recalcular o resto do Início.
  app.get('/painel/vendas', auth, async (request) => {
    const q = z.object({ periodo: z.enum(['hoje', 'ontem', 'semana', 'mes', 'outro']).default('hoje'), de: z.string().optional(), ate: z.string().optional() }).parse(request.query);
    return painelVendas(db, ator(request), q.periodo, new Date(), q.periodo === 'outro' ? { de: q.de ?? '', ate: q.ate ?? '' } : undefined);
  });
  app.get('/relatorios/vendas', auth, async (request) =>
    relatorioVendas(db, ator(request), periodo.extend({ agrupar: z.enum(['dia', 'semana']).default('dia') }).parse(request.query)),
  );
  // REL-007: cada venda do período, os cancelados e o vendido de cada produto.
  app.get('/relatorios/vendas/detalhe', auth, async (request) => vendasDetalhadas(db, ator(request), periodo.parse(request.query)));
  app.get('/relatorios/caixa', auth, async (request) => relatorioCaixa(db, ator(request), periodo.parse(request.query)));
  // REL-007 (e): um caixa aberto, com cada lançamento e o recebido fora da gaveta.
  app.get('/relatorios/caixa/:id', auth, async (request) => caixaDoRelatorio(db, ator(request), z.object({ id: z.uuid() }).parse(request.params).id));
  app.get('/relatorios/entregadores', auth, async (request) => relatorioEntregadores(db, ator(request), periodo.parse(request.query)));
  // REL-007 (f): cada entrega do período, com quem levou.
  app.get('/relatorios/entregas', auth, async (request) => entregasDetalhadas(db, ator(request), periodo.parse(request.query)));
  // LOG-001: cada alteração do sistema, com filtros e 50 por página; só os proprietários.
  app.get('/relatorios/logs', auth, async (request) => listarLogs(db, ator(request), request.query));
  app.get('/relatorios/servico', auth, async (request) => relatorioServico(db, ator(request), periodo.parse(request.query)));
}
