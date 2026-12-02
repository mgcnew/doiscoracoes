import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { buscarPessoa } from '../acesso/pessoas.ts';
import { entrar, pessoasParaEntrar, sair, trocarPin, type ParametrosAcesso } from '../acesso/sessao.ts';
import type { Db } from '../db/index.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const entrarSchema = z.object({ pessoaId: z.string(), pin: z.string() });
const trocarPinSchema = z.object({ pinAtual: z.string(), pinNovo: z.string() });

export function rotasAcesso(app: FastifyInstance, db: Db, params: ParametrosAcesso): void {
  app.get('/acesso/pessoas', async () => ({ pessoas: await pessoasParaEntrar(db) }));

  app.post('/acesso/entrar', async (request) => {
    const { pessoaId, pin } = entrarSchema.parse(request.body);
    return entrar(db, params, pessoaId, pin);
  });

  const comPinProvisorio = { preHandler: exigirSessao(db, { permitirPinProvisorio: true }) };

  app.get('/acesso/eu', comPinProvisorio, async (request) => {
    const sessao = sessaoDe(request);
    return { pessoa: await buscarPessoa(db, sessao.ator.id), trocaPinObrigatoria: sessao.trocaPinObrigatoria };
  });

  app.post('/acesso/sair', comPinProvisorio, async (request, reply) => {
    await sair(db, sessaoDe(request).id);
    return reply.code(204).send();
  });

  app.post('/acesso/trocar-pin', comPinProvisorio, async (request, reply) => {
    const { pinAtual, pinNovo } = trocarPinSchema.parse(request.body);
    await trocarPin(db, sessaoDe(request), pinAtual, pinNovo);
    return reply.code(204).send();
  });
}
