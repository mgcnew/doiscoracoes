import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Db } from '../db/index.ts';
import { baixarBackup, baixarDoServidor, backupsDoServidor, decifrar, exigirProprietario, restaurarBackup, resumoDoBackup } from '../backup/backup.ts';
import { ErroDeRegra } from '../erros.ts';
import { exigirSessao, sessaoDe } from './autenticacao.ts';

/** Arquivos conferidos esperando a confirmação (10 minutos), para não mandar o backup duas vezes. */
const conferidos = new Map<string, { conteudo: Buffer; pessoa: string; ate: number }>();

/** EST-07a: backup e restauração, só para os proprietários. */
export function rotasBackup(app: FastifyInstance, db: Db, arquivosDir: string): void {
  const auth = { preHandler: exigirSessao(db) };
  const ator = (request: Parameters<typeof sessaoDe>[0]) => sessaoDe(request).ator;
  const nomeDoArquivo = (d: Date) => `doiscoracoes-backup-${d.toISOString().slice(0, 16).replace(/[:T]/g, '-')}.dcbackup`;
  const enviarArquivo = (reply: FastifyReply, arquivo: Buffer) =>
    reply.header('content-type', 'application/octet-stream').header('content-disposition', `attachment; filename="${nomeDoArquivo(new Date())}"`).send(arquivo);

  // O arquivo do backup chega como está, sem JSON.
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: 500 * 1024 * 1024 }, (_req, corpo, feito) => feito(null, corpo));

  app.post('/backup/baixar', auth, async (request, reply) => enviarArquivo(reply, await baixarBackup(db, ator(request), arquivosDir, z.object({ senha: z.string() }).parse(request.body).senha)));

  app.get('/backup/servidor', auth, async (request) => ({ backups: await backupsDoServidor(ator(request), arquivosDir) }));
  app.post('/backup/servidor/:nome/baixar', auth, async (request, reply) => {
    const { nome } = z.object({ nome: z.string().max(80) }).parse(request.params);
    return enviarArquivo(reply, await baixarDoServidor(db, ator(request), arquivosDir, nome, z.object({ senha: z.string() }).parse(request.body).senha));
  });

  // Conferir: abre com a senha e mostra o que tem; nada muda ainda.
  app.post('/backup/conferir', { ...auth, bodyLimit: 500 * 1024 * 1024 }, async (request) => {
    const a = ator(request);
    exigirProprietario(a);
    const senha = z.string().min(1).parse(request.headers['x-backup-senha']);
    if (!Buffer.isBuffer(request.body)) throw new ErroDeRegra('backup_invalido', 'Envie o arquivo do backup', 422);
    const conteudo = decifrar(request.body, decodeURIComponent(senha));
    const resumo = resumoDoBackup(conteudo);
    for (const [k, v] of conferidos) if (v.ate < Date.now()) conferidos.delete(k);
    const token = randomUUID();
    conferidos.set(token, { conteudo, pessoa: a.id, ate: Date.now() + 10 * 60 * 1000 });
    return { token, resumo };
  });

  app.post('/backup/restaurar', auth, async (request) => {
    const a = ator(request);
    const { token, confirmacao } = z.object({ token: z.string(), confirmacao: z.string() }).parse(request.body);
    const pendente = conferidos.get(token);
    if (!pendente || pendente.ate < Date.now() || pendente.pessoa !== a.id) throw new ErroDeRegra('conferir_de_novo', 'Escolha o arquivo e confira de novo antes de restaurar', 409);
    await restaurarBackup(db, a, arquivosDir, pendente.conteudo, confirmacao);
    conferidos.delete(token);
    return { ok: true };
  });
}
