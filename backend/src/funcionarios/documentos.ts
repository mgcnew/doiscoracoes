import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import { exigirGestaoDaEquipe } from '../acesso/pessoas.ts';
import type { Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado } from '../erros.ts';

/**
 * FUN-003: documentos dos funcionários (PDF ou foto), só para os proprietários. O arquivo fica na
 * pasta do servidor com um nome sorteado; o tipo é conferido pelos primeiros bytes, não pela extensão.
 * Abrir um documento fica na auditoria.
 */

export const TAMANHO_MAXIMO = 10 * 1024 * 1024;

const ASSINATURAS: Array<{ mime: string; ext: string; confere: (b: Buffer) => boolean }> = [
  { mime: 'application/pdf', ext: 'pdf', confere: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
  { mime: 'image/jpeg', ext: 'jpg', confere: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: 'png', confere: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/webp', ext: 'webp', confere: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
];

export const anexoSchema = z.object({
  /** Como aparece na lista: "RG", "Carteira de trabalho", "Atestado de 02/12". */
  nome: z.string().trim().min(1).max(120),
  /** Conteúdo em base64 (sem o prefixo data:). */
  conteudo: z.string().min(1),
});

export async function listarDocumentos(db: Kysely<Database>, ator: Ator, pessoaId: string) {
  exigirGestaoDaEquipe(ator);
  const docs = await db
    .selectFrom('funcionario_documento as d')
    .innerJoin('pessoa as p', 'p.id', 'd.enviado_por')
    .select(['d.id', 'd.nome', 'd.tipo_mime', 'd.tamanho', 'd.enviado_em', 'p.nome as enviadoPor'])
    .where('d.pessoa_id', '=', pessoaId)
    .where('d.arquivado_em', 'is', null)
    .orderBy('d.enviado_em', 'desc')
    .execute();
  return docs.map((d) => ({ id: d.id, nome: d.nome, tipo: d.tipo_mime, tamanho: d.tamanho, enviadoEm: d.enviado_em, enviadoPor: d.enviadoPor }));
}

export async function anexarDocumento(db: Db, dir: string, ator: Ator, pessoaId: string, entrada: unknown) {
  exigirGestaoDaEquipe(ator);
  const d = anexoSchema.parse(entrada);
  const bytes = Buffer.from(d.conteudo, 'base64');
  if (bytes.length === 0) throw new ErroDeRegra('arquivo_vazio', 'O arquivo está vazio');
  if (bytes.length > TAMANHO_MAXIMO) throw new ErroDeRegra('arquivo_grande', 'O arquivo passa de 10 MB; tire uma foto menor ou reduza o PDF', 413);
  const tipo = ASSINATURAS.find((a) => a.confere(bytes));
  if (!tipo) throw new ErroDeRegra('tipo_invalido', 'Envie um PDF ou uma foto (JPG, PNG ou WebP)', 415);
  const p = await db.selectFrom('pessoa').select('id').where('id', '=', pessoaId).executeTakeFirst();
  if (!p) throw naoEncontrado('Funcionário');

  const arquivo = `${randomUUID()}.${tipo.ext}`;
  await mkdir(dir, { recursive: true });
  // Grava o arquivo antes do registro: se o banco falhar, sobra um arquivo sem uso, nunca um registro sem arquivo.
  await writeFile(join(dir, arquivo), bytes, { flag: 'wx', mode: 0o600 });
  return db.transaction().execute(async (trx) => {
    const { id } = await trx
      .insertInto('funcionario_documento')
      .values({ pessoa_id: pessoaId, nome: d.nome, tipo_mime: tipo.mime, tamanho: bytes.length, arquivo, enviado_por: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'documento.anexar', entidade: 'funcionario_documento', entidade_id: id, depois: { pessoa: pessoaId, nome: d.nome, tipo: tipo.mime, tamanho: bytes.length } });
    return { id };
  });
}

/** Devolve o arquivo para abrir ou baixar; cada abertura fica na auditoria (FUN-003). */
export async function abrirDocumento(db: Db, dir: string, ator: Ator, pessoaId: string, documentoId: string) {
  exigirGestaoDaEquipe(ator);
  const doc = await db
    .selectFrom('funcionario_documento')
    .select(['id', 'nome', 'tipo_mime', 'arquivo'])
    .where('id', '=', documentoId)
    .where('pessoa_id', '=', pessoaId)
    .where('arquivado_em', 'is', null)
    .executeTakeFirst();
  if (!doc) throw naoEncontrado('Documento');
  const bytes = await readFile(join(dir, doc.arquivo)).catch(() => {
    throw new ErroDeRegra('arquivo_sumiu', 'O arquivo deste documento não está no servidor; avise o responsável pelo sistema', 410);
  });
  await registrarAuditoria(db, { autor_id: ator.id, acao: 'documento.abrir', entidade: 'funcionario_documento', entidade_id: doc.id });
  return { nome: doc.nome, tipo: doc.tipo_mime, bytes };
}

/** Tira da lista. O arquivo fica guardado até a regra de retenção (seção 8, item 21). */
export async function arquivarDocumento(db: Db, ator: Ator, pessoaId: string, documentoId: string) {
  exigirGestaoDaEquipe(ator);
  await db.transaction().execute(async (trx) => {
    const r = await trx
      .updateTable('funcionario_documento')
      .set({ arquivado_em: new Date(), arquivado_por: ator.id })
      .where('id', '=', documentoId)
      .where('pessoa_id', '=', pessoaId)
      .where('arquivado_em', 'is', null)
      .executeTakeFirst();
    if (!r.numUpdatedRows) throw naoEncontrado('Documento');
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'documento.arquivar', entidade: 'funcionario_documento', entidade_id: documentoId });
  });
}
