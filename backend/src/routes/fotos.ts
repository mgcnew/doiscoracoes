import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/index.ts';
import { lerFoto } from '../arquivos/fotos.ts';
import { fotoDoLink } from '../arquivos/fotoPorLink.ts';
import { trocarFotoDaPessoa, trocarFotoDoProduto } from '../arquivos/fotosCadastro.ts';
import { trocarImagemDaPromocao } from '../catalogo/catalogo.ts';
import { naoEncontrado } from '../erros.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const idSchema = z.object({ id: z.uuid() });

/** FOT-001: fotos da equipe e dos produtos. Abrir é público (nome sorteado); pôr e tirar, com sessão. */
export function rotasFotos(app: FastifyInstance, db: Db, arquivosDir: string): void {
  const auth = { preHandler: exigirSessao(db) };
  // 3 MB de foto viram ~4 MB em base64.
  const envio = { ...auth, bodyLimit: 5 * 1024 * 1024 };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;
  const id = (request: { params: unknown }) => idSchema.parse(request.params).id;

  app.get('/fotos/:arquivo', async (request, reply) => {
    const { arquivo } = z.object({ arquivo: z.string().max(60) }).parse(request.params);
    const foto = await lerFoto(arquivosDir, arquivo);
    if (!foto) throw naoEncontrado('Foto');
    // O nome muda a cada troca: o navegador pode guardar a foto para sempre.
    return reply.header('content-type', foto.mime).header('cache-control', 'public, max-age=31536000, immutable').send(foto.bytes);
  });

  // FOT-002: baixa a imagem de um link para o aparelho enquadrar; só para quem está na sessão.
  app.post('/fotos/do-link', auth, async (request) => fotoDoLink(request.body));
  app.put('/pessoas/:id/foto', envio, async (request) => trocarFotoDaPessoa(db, arquivosDir, ator(request), id(request), request.body));
  app.delete('/pessoas/:id/foto', auth, async (request) => trocarFotoDaPessoa(db, arquivosDir, ator(request), id(request), null));
  app.put('/produtos/:id/foto', envio, async (request) => trocarFotoDoProduto(db, arquivosDir, ator(request), id(request), request.body));
  app.put('/promocoes/:id/imagem', envio, async (request) => trocarImagemDaPromocao(db, arquivosDir, ator(request), id(request), request.body));
  app.delete('/promocoes/:id/imagem', auth, async (request) => trocarImagemDaPromocao(db, arquivosDir, ator(request), id(request), null));
  app.delete('/produtos/:id/foto', auth, async (request) => trocarFotoDoProduto(db, arquivosDir, ator(request), id(request), null));
}
