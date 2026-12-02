import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import {
  alterarPessoa,
  buscarPessoa,
  criarPessoa,
  desativarPessoa,
  listarPessoas,
  reativarPessoa,
  type AlteracaoPessoa,
  type NovaPessoa,
} from '../acesso/pessoas.ts';
import { pode } from '../acesso/permissoes.ts';
import { redefinirPin } from '../acesso/sessao.ts';
import type { Db } from '../db/index.ts';
import { semPermissao } from '../erros.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const idSchema = z.object({ id: z.uuid() });
const motivoSchema = z.object({ motivo: z.string() });

/** Cadastro da equipe e permissões: tudo só para quem tem acesso total (D-06, EST-06). */
export function rotasPessoas(app: FastifyInstance, db: Db): void {
  const auth = { preHandler: exigirSessao(db) };

  app.get('/pessoas', auth, async (request) => {
    if (!pode(sessaoDe(request).ator, 'gerir_equipe')) throw semPermissao();
    return { pessoas: await listarPessoas(db) };
  });

  app.get('/pessoas/:id', auth, async (request) => {
    const { id } = idSchema.parse(request.params);
    const { ator } = sessaoDe(request);
    // Cada pessoa vê o próprio cadastro (D-04); o resto da equipe, só os proprietários.
    if (ator.id !== id && !pode(ator, 'gerir_equipe')) throw semPermissao();
    return buscarPessoa(db, id);
  });

  app.post('/pessoas', auth, async (request, reply) => {
    // O serviço valida o corpo com o mesmo schema que define o tipo.
    const criada = await criarPessoa(db, sessaoDe(request).ator, request.body as NovaPessoa);
    return reply.code(201).send(criada);
  });

  app.patch('/pessoas/:id', auth, async (request) => {
    const { id } = idSchema.parse(request.params);
    return alterarPessoa(db, sessaoDe(request).ator, id, request.body as AlteracaoPessoa);
  });

  app.post('/pessoas/:id/desativar', auth, async (request) => {
    const { id } = idSchema.parse(request.params);
    const { motivo } = motivoSchema.parse(request.body);
    return desativarPessoa(db, sessaoDe(request).ator, id, motivo);
  });

  app.post('/pessoas/:id/reativar', auth, async (request) => {
    const { id } = idSchema.parse(request.params);
    return reativarPessoa(db, sessaoDe(request).ator, id);
  });

  app.post('/pessoas/:id/redefinir-pin', auth, async (request) => {
    const { id } = idSchema.parse(request.params);
    const { motivo } = motivoSchema.parse(request.body);
    return { pinProvisorio: await redefinirPin(db, sessaoDe(request).ator, id, motivo) };
  });
}
