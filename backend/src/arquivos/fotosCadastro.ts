import { pode, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import { naoEncontrado, semPermissao } from '../erros.ts';
import { apagarFoto, guardarFoto, urlDaFoto } from './fotos.ts';

/**
 * FOT-001: pôr, trocar ou tirar (`entrada` nula) a foto. A pessoa cuida da própria foto; os
 * proprietários, da de qualquer um. A foto do produto é de quem edita produtos.
 */
export async function trocarFotoDaPessoa(db: Db, dir: string, ator: Ator, pessoaId: string, entrada: unknown | null) {
  if (ator.id !== pessoaId && !pode(ator, 'gerir_equipe')) throw semPermissao('Só os proprietários trocam a foto de outra pessoa');
  const antes = await db.selectFrom('pessoa').select('foto').where('id', '=', pessoaId).executeTakeFirst();
  if (!antes) throw naoEncontrado('Pessoa');
  const arquivo = entrada === null ? null : await guardarFoto(dir, entrada);
  await db.transaction().execute(async (trx) => {
    await trx.updateTable('pessoa').set({ foto: arquivo, atualizado_em: new Date() }).where('id', '=', pessoaId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: arquivo ? 'pessoa.foto' : 'pessoa.tirar_foto', entidade: 'pessoa', entidade_id: pessoaId, antes: { foto: antes.foto }, depois: { foto: arquivo } });
  });
  await apagarFoto(dir, antes.foto);
  return { foto: urlDaFoto(arquivo) };
}

export async function trocarFotoDoProduto(db: Db, dir: string, ator: Ator, produtoId: string, entrada: unknown | null) {
  if (!pode(ator, 'pr_preco')) throw semPermissao();
  const antes = await db.selectFrom('produto').select('foto').where('id', '=', produtoId).executeTakeFirst();
  if (!antes) throw naoEncontrado('Produto');
  const arquivo = entrada === null ? null : await guardarFoto(dir, entrada);
  await db.transaction().execute(async (trx) => {
    await trx.updateTable('produto').set({ foto: arquivo, atualizado_em: new Date() }).where('id', '=', produtoId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: arquivo ? 'produto.foto' : 'produto.tirar_foto', entidade: 'produto', entidade_id: produtoId, antes: { foto: antes.foto }, depois: { foto: arquivo } });
  });
  await apagarFoto(dir, antes.foto);
  return { foto: urlDaFoto(arquivo) };
}
