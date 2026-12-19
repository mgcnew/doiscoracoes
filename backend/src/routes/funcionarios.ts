import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { avisoEscala, lerEscala, gravarEscala } from '../funcionarios/escala.ts';
import { darAcesso, tirarAcesso } from '../acesso/pessoas.ts';
import type { Db } from '../db/index.ts';
import { abrirDocumento, anexarDocumento, arquivarDocumento, listarDocumentos } from '../funcionarios/documentos.ts';
import { buscarFicha, cadastrarFuncionario, desligarFuncionario, listarFuncionarios, salvarFicha } from '../funcionarios/funcionarios.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

const idSchema = z.object({ id: z.uuid() });
const docSchema = z.object({ id: z.uuid(), doc: z.uuid() });

/** Funcionários (FUN-001 a FUN-003). Cada serviço confere quem pode (ficha e documentos: proprietários). */
export function rotasFuncionarios(app: FastifyInstance, db: Db, arquivosDir: string): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;
  const id = (request: { params: unknown }) => idSchema.parse(request.params).id;

  app.get('/escala/aviso', auth, async request => avisoEscala(db, ator(request)));
  app.get('/escala', auth, async request => lerEscala(db, ator(request), request.query));
  app.put('/escala', auth, async request => gravarEscala(db, ator(request), request.body));

  app.get('/funcionarios', auth, async (request) => ({ funcionarios: await listarFuncionarios(db, ator(request)) }));
  app.post('/funcionarios', auth, async (request, reply) => reply.code(201).send(await cadastrarFuncionario(db, ator(request), request.body)));
  app.get('/funcionarios/:id/ficha', auth, async (request) => buscarFicha(db, ator(request), id(request)));
  app.put('/funcionarios/:id/ficha', auth, async (request) => salvarFicha(db, ator(request), id(request), request.body));
  app.post('/funcionarios/:id/desligar', auth, async (request) => desligarFuncionario(db, ator(request), id(request), request.body));
  app.post('/funcionarios/:id/acesso', auth, async (request) => darAcesso(db, ator(request), id(request), request.body as never));
  app.delete('/funcionarios/:id/acesso', auth, async (request) => tirarAcesso(db, ator(request), id(request)));

  app.get('/funcionarios/:id/documentos', auth, async (request) => ({ documentos: await listarDocumentos(db, ator(request), id(request)) }));
  // Até 10 MB de arquivo, que em base64 fica perto de 13,4 MB.
  app.post('/funcionarios/:id/documentos', { ...auth, bodyLimit: 15 * 1024 * 1024 }, async (request, reply) =>
    reply.code(201).send(await anexarDocumento(db, arquivosDir, ator(request), id(request), request.body)),
  );
  app.get('/funcionarios/:id/documentos/:doc', auth, async (request, reply) => {
    const p = docSchema.parse(request.params);
    const d = await abrirDocumento(db, arquivosDir, ator(request), p.id, p.doc);
    return reply
      .header('content-type', d.tipo)
      .header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(d.nome)}`)
      .header('cache-control', 'no-store')
      .header('x-content-type-options', 'nosniff')
      .send(d.bytes);
  });
  app.delete('/funcionarios/:id/documentos/:doc', auth, async (request, reply) => {
    const p = docSchema.parse(request.params);
    await arquivarDocumento(db, ator(request), p.id, p.doc);
    return reply.code(204).send();
  });
}
