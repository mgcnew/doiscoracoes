import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import {
  abrirCaixa,
  categoriasDespesa,
  fecharCaixa,
  historicoDeFechamentos,
  recebidoForaDaGaveta,
  reconhecerDiferenca,
  registrarMovimento,
  reverterMovimento,
  situacaoDoCaixa, conferirContagem, devolucoesPendentes } from '../caixa/caixa.ts';
import type { Db } from '../db/index.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const idSchema = z.object({ id: z.uuid() });

/** Caixa do turno. Cada serviço confere a permissão e valida o corpo com o próprio schema. */
export function rotasCaixa(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;

  app.get('/caixa', auth, async (request) => {
    const s = await situacaoDoCaixa(db, ator(request));
    const turno = s.aberto ?? s.ultimoFechado;
    return { ...s, categoriasDespesa: await categoriasDespesa(db), foraDaGaveta: turno ? await recebidoForaDaGaveta(db, turno) : [] };
  });
  app.get('/caixa/fechamentos', auth, async (request) => ({ fechamentos: await historicoDeFechamentos(db, ator(request)) }));
  app.post('/caixa/abrir', auth, async (request, reply) => reply.code(201).send(await abrirCaixa(db, ator(request), request.body as never)));
  app.post('/caixa/movimentos', auth, async (request, reply) => reply.code(201).send(await registrarMovimento(db, ator(request), request.body as never)));
  app.post('/caixa/movimentos/:id/reverter', auth, async (request) => {
    const { motivo } = z.object({ motivo: z.string() }).parse(request.body);
    return reverterMovimento(db, ator(request), idSchema.parse(request.params).id, motivo);
  });
  app.post('/caixa/conferir', auth, async (request) => conferirContagem(db, ator(request), request.body));
  app.get('/caixa/devolucoes', auth, async () => ({ devolucoes: await devolucoesPendentes(db) }));
  app.post('/caixa/fechar', auth, async (request) => fecharCaixa(db, ator(request), request.body as never));
  app.post('/caixa/fechamentos/:id/reconhecer', auth, async (request) => reconhecerDiferenca(db, ator(request), idSchema.parse(request.params).id));
}
