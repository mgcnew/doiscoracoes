import type { FastifyRequest } from 'fastify';
import { sessaoDoToken, type SessaoAtual } from '../acesso/sessao.ts';
import type { Db } from '../db/index.ts';
import { ErroDeRegra } from '../erros.ts';

declare module 'fastify' {
  interface FastifyRequest {
    sessao: SessaoAtual | null;
  }
}

/**
 * preHandler que exige sessão válida (`Authorization: Bearer <token>`).
 * Com o PIN ainda provisório, só passam as rotas que o permitem: trocar o PIN, ver quem sou e sair.
 */
export function exigirSessao(db: Db, { permitirPinProvisorio = false } = {}) {
  return async (request: FastifyRequest) => {
    const [tipo, token] = (request.headers.authorization ?? '').split(' ');
    const sessao = tipo === 'Bearer' && token ? await sessaoDoToken(db, token) : null;
    if (!sessao) throw new ErroDeRegra('sem_sessao', 'Entre de novo para continuar', 401);
    if (sessao.trocaPinObrigatoria && !permitirPinProvisorio) {
      throw new ErroDeRegra('troca_pin_obrigatoria', 'Troque o código provisório antes de continuar', 403);
    }
    request.sessao = sessao;
  };
}

/** Sessão da requisição; só use depois de `exigirSessao`. */
export function sessaoDe(request: FastifyRequest): SessaoAtual {
  if (!request.sessao) throw new Error('rota sem exigirSessao');
  return request.sessao;
}
