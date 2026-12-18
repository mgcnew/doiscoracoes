import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { pessoaNaSessao, carregarAtor } from '../acesso/pessoas.ts';
import { pode } from '../acesso/permissoes.ts';
import { definirExigencia, foraDaRede, foraDoRestaurante, registrarAparelho, revogarAparelho, situacaoDaRede } from '../acesso/rede.ts';
import { autorizarModoPdv, entrar, pessoaPeloNome, pessoasParaEntrar, sair, trocarPin, type ParametrosAcesso } from '../acesso/sessao.ts';
import type { Db } from '../db/index.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

// A pessoa digita o nome ou o apelido (EST-11); pessoaId fica para os testes e ferramentas internas.
const entrarSchema = z.union([z.object({ pessoaId: z.string(), pin: z.string() }), z.object({ nome: z.string().max(80), pin: z.string() })]);
const trocarPinSchema = z.object({ pinAtual: z.string(), pinNovo: z.string() });

export function rotasAcesso(app: FastifyInstance, db: Db, params: ParametrosAcesso): void {
  // A tela de entrada não recebe nomes (EST-11): só se o aparelho está fora da rede (EST-10) e se a instalação já tem alguém.
  app.get('/acesso/tela', async (request) => ({
    foraDaRede: await foraDaRede(db, request.ip),
    semCadastro: (await pessoasParaEntrar(db)).length === 0,
  }));

  app.post('/acesso/entrar', async (request) => {
    const d = entrarSchema.parse(request.body);
    const pessoaId = 'pessoaId' in d ? d.pessoaId : ((await pessoaPeloNome(db, d.nome)) ?? '');
    // Sem a permissão, de fora nem o código é conferido: tentar PINs de casa não adianta.
    if (z.uuid().safeParse(pessoaId).success && (await foraDaRede(db, request.ip))) {
      const ator = await carregarAtor(db, pessoaId).catch(() => null);
      if (ator && !pode(ator, 'acesso_externo')) throw foraDoRestaurante();
    }
    return entrar(db, params, pessoaId, d.pin);
  });

  const comPinProvisorio = { preHandler: exigirSessao(db, { permitirPinProvisorio: true }) };

  app.get('/acesso/eu', comPinProvisorio, async (request) => {
    const sessao = sessaoDe(request);
    return { pessoa: await pessoaNaSessao(db, sessao.ator.id), trocaPinObrigatoria: sessao.trocaPinObrigatoria };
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

  // EST-10: aparelhos do restaurante e a regra da rede, só para os proprietários.
  const auth = { preHandler: exigirSessao(db) };

  // INT-005 (d): quem está no aparelho liga ou desliga o modo PDV com o código de um proprietário.
  app.post('/aparelho/modo-pdv', auth, async (request) => {
    const d = z.object({ nome: z.string().max(80), pin: z.string(), ligar: z.boolean() }).parse(request.body);
    return autorizarModoPdv(db, params, sessaoDe(request).ator, d);
  });
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;
  app.get('/configuracoes/rede', auth, async (request) => situacaoDaRede(db, ator(request), request.ip));
  app.put('/configuracoes/rede', auth, async (request, reply) => {
    await definirExigencia(db, ator(request), request.body, request.ip);
    return reply.code(204).send();
  });
  app.post('/configuracoes/aparelhos', auth, async (request) => registrarAparelho(db, ator(request), request.body, request.ip));
  app.delete('/configuracoes/aparelhos/:id', auth, async (request, reply) => {
    await revogarAparelho(db, ator(request), z.object({ id: z.uuid() }).parse(request.params).id);
    return reply.code(204).send();
  });
}
