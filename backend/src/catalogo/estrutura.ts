import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import { pode, type Ator, type Permissao } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';

/**
 * Estrutura do catálogo pela tela (pendência da etapa 5): categorias, tamanhos, bordas e adicionais,
 * inclusive os desativados, para cadastrar e corrigir sem precisar da API. Mudar exige "Alterar
 * preços" (`pr_preco`), como os produtos; ligar e desligar borda ou adicional, "Ligar e desligar
 * produtos" (`pr_disp`).
 */

function exigir(ator: Ator, p: Permissao): void {
  if (!pode(ator, p)) throw semPermissao();
}

const texto = z.string().trim().min(1).max(80);

export async function estruturaDoCatalogo(db: Kysely<Database>) {
  const [categorias, tamanhos, complementos, precos, cats, cTams] = await Promise.all([
    db
      .selectFrom('categoria as c')
      .select(['c.id', 'c.nome', 'c.ordem', 'c.ativo', sql<number>`(select count(*) from produto p where p.categoria_id = c.id and p.ativo)::int`.as('produtos')])
      .orderBy('c.ativo', 'desc')
      .orderBy('c.ordem')
      .orderBy('c.nome')
      .execute(),
    db
      .selectFrom('tamanho as t')
      .select([
        't.id',
        't.nome',
        't.fatias',
        't.ordem',
        't.ativo',
        sql<number>`(select count(distinct v.produto_id) from variacao v join produto p on p.id = v.produto_id where v.tamanho_id = t.id and v.ativo and p.ativo)::int`.as('produtos'),
      ])
      .orderBy('t.ativo', 'desc')
      .orderBy('t.ordem')
      .execute(),
    db.selectFrom('complemento').selectAll().orderBy('ativo', 'desc').orderBy('tipo').orderBy('ordem').orderBy('nome').execute(),
    db.selectFrom('complemento_preco').selectAll().execute(),
    db.selectFrom('complemento_categoria').selectAll().execute(),
    db.selectFrom('categoria_tamanho').selectAll().execute(),
  ]);
  return {
    // CAT-001: os tamanhos de cada categoria, na ordem dos tamanhos.
    categorias: categorias.map((c) => ({ ...c, tamanhos: tamanhos.filter((t) => cTams.some((x) => x.categoria_id === c.id && x.tamanho_id === t.id)).map((t) => t.id) })),
    tamanhos,
    complementos: complementos.map((c) => ({
      id: c.id,
      tipo: c.tipo,
      nome: c.nome,
      ativo: c.ativo,
      disponivel: c.disponivel,
      padrao: c.padrao,
      precos: precos.filter((p) => p.complemento_id === c.id).map((p) => ({ tamanhoId: p.tamanho_id, centavos: p.preco_centavos })),
      categorias: cats.filter((x) => x.complemento_id === c.id).map((x) => x.categoria_id),
    })),
  };
}

export const alteracaoCategoriaSchema = z.object({ nome: texto, ordem: z.number().int(), ativo: z.boolean() }).partial();

/** Desativar categoria com produto ativo faria o produto sumir do cardápio sem aviso: é recusado. */
export async function alterarCategoria(db: Db, ator: Ator, categoriaId: string, entrada: unknown) {
  exigir(ator, 'pr_preco');
  const d = alteracaoCategoriaSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('categoria').selectAll().where('id', '=', categoriaId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Categoria');
    if (d.ativo === false && antes.ativo) {
      const { n } = await trx.selectFrom('produto').select(sql<number>`count(*)::int`.as('n')).where('categoria_id', '=', categoriaId).where('ativo', '=', true).executeTakeFirstOrThrow();
      if (n) throw new ErroDeRegra('categoria_em_uso', `${antes.nome} tem ${n} ${n === 1 ? 'produto ativo' : 'produtos ativos'}: mude de categoria ou desative antes`, 409);
    }
    const depois = await trx.updateTable('categoria').set(d).where('id', '=', categoriaId).returningAll().executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'categoria.alterar', entidade: 'categoria', entidade_id: categoriaId, antes, depois });
    return depois;
  });
}

export const tamanhosDaCategoriaSchema = z.object({ tamanhos: z.array(z.uuid()).max(20) });

/**
 * CAT-001: os tamanhos que a categoria usa. Tirar um tamanho em que um produto ativo dela ainda
 * tem preço é recusado, dizendo qual produto.
 */
export async function definirTamanhosDaCategoria(db: Db, ator: Ator, categoriaId: string, entrada: unknown) {
  exigir(ator, 'pr_preco');
  const { tamanhos } = tamanhosDaCategoriaSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const categoria = await trx.selectFrom('categoria').select(['id', 'nome']).where('id', '=', categoriaId).forUpdate().executeTakeFirst();
    if (!categoria) throw naoEncontrado('Categoria');
    const antes = (await trx.selectFrom('categoria_tamanho').select('tamanho_id').where('categoria_id', '=', categoriaId).execute()).map((x) => x.tamanho_id);
    const saem = antes.filter((t) => !tamanhos.includes(t));
    if (saem.length) {
      const emUso = await trx
        .selectFrom('variacao as v')
        .innerJoin('produto as p', 'p.id', 'v.produto_id')
        .innerJoin('tamanho as t', 't.id', 'v.tamanho_id')
        .select(['p.nome as produto', 't.nome as tamanho'])
        .where('p.categoria_id', '=', categoriaId)
        .where('p.ativo', '=', true)
        .where('v.ativo', '=', true)
        .where('v.tamanho_id', 'in', saem)
        .orderBy('p.nome')
        .execute();
      if (emUso[0]) {
        const outros = emUso.length - 1;
        throw new ErroDeRegra('tamanho_em_uso', `${emUso[0].produto}${outros ? ` e mais ${outros}` : ''} ainda ${outros ? 'têm' : 'tem'} preço em ${emUso[0].tamanho}: tire o preço antes`, 409);
      }
    }
    await trx.deleteFrom('categoria_tamanho').where('categoria_id', '=', categoriaId).execute();
    if (tamanhos.length) await trx.insertInto('categoria_tamanho').values(tamanhos.map((tamanho_id) => ({ categoria_id: categoriaId, tamanho_id }))).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'categoria.tamanhos', entidade: 'categoria', entidade_id: categoriaId, antes: { tamanhos: antes }, depois: { tamanhos } });
  });
}

export const alteracaoTamanhoSchema = z.object({ nome: texto, fatias: z.number().int().positive().nullable(), ordem: z.number().int(), ativo: z.boolean() }).partial();

/** Desativar tamanho com preço em produto ativo tiraria essa opção do pedido: é recusado. */
export async function alterarTamanho(db: Db, ator: Ator, tamanhoId: string, entrada: unknown) {
  exigir(ator, 'pr_preco');
  const d = alteracaoTamanhoSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('tamanho').selectAll().where('id', '=', tamanhoId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Tamanho');
    if (d.ativo === false && antes.ativo) {
      const { n } = await trx
        .selectFrom('variacao as v')
        .innerJoin('produto as p', 'p.id', 'v.produto_id')
        .select(sql<number>`count(distinct v.produto_id)::int`.as('n'))
        .where('v.tamanho_id', '=', tamanhoId)
        .where('v.ativo', '=', true)
        .where('p.ativo', '=', true)
        .executeTakeFirstOrThrow();
      if (n) throw new ErroDeRegra('tamanho_em_uso', `${antes.nome} tem preço em ${n} ${n === 1 ? 'produto ativo' : 'produtos ativos'}: tire o preço desse tamanho antes`, 409);
    }
    const depois = await trx.updateTable('tamanho').set(d).where('id', '=', tamanhoId).returningAll().executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'tamanho.alterar', entidade: 'tamanho', entidade_id: tamanhoId, antes, depois });
    return depois;
  });
}

export const alteracaoComplementoSchema = z.object({
  nome: texto,
  /** Preço por tamanho; `tamanhoId: null` é o preço único (adicional que não depende do tamanho). */
  precos: z
    .array(z.object({ tamanhoId: z.uuid().nullable(), centavos: z.number().int().min(0) }))
    .min(1)
    .refine((ps) => new Set(ps.map((p) => p.tamanhoId)).size === ps.length, 'Um preço por tamanho'),
  categorias: z.array(z.uuid()).min(1, 'Escolha em quais categorias vale'),
  ativo: z.boolean(),
  /** CAR-006: só borda; sem valor, fica como está. */
  padrao: z.boolean().optional(),
});

/** Borda ou adicional: nome, preços por tamanho, categorias em que vale e se está ativo. Troca tudo de uma vez. */
export async function alterarComplemento(db: Db, ator: Ator, complementoId: string, entrada: unknown) {
  exigir(ator, 'pr_preco');
  const d = alteracaoComplementoSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('complemento').selectAll().where('id', '=', complementoId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Borda ou adicional');
    const precosAntes = await trx.selectFrom('complemento_preco').selectAll().where('complemento_id', '=', complementoId).execute();
    if (d.padrao && antes.tipo !== 'borda') throw new ErroDeRegra('padrao_so_borda', 'Só borda pode vir marcada');
    await trx
      .updateTable('complemento')
      .set({ nome: d.nome, ativo: d.ativo, ...(d.padrao !== undefined && { padrao: d.padrao }) })
      .where('id', '=', complementoId)
      .execute();
    await trx.deleteFrom('complemento_preco').where('complemento_id', '=', complementoId).execute();
    await trx
      .insertInto('complemento_preco')
      .values(d.precos.map((p) => ({ complemento_id: complementoId, tamanho_id: p.tamanhoId, preco_centavos: p.centavos })))
      .execute();
    await trx.deleteFrom('complemento_categoria').where('complemento_id', '=', complementoId).execute();
    await trx.insertInto('complemento_categoria').values(d.categorias.map((categoria_id) => ({ complemento_id: complementoId, categoria_id }))).execute();
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'complemento.alterar',
      entidade: 'complemento',
      entidade_id: complementoId,
      antes: { ...antes, precos: precosAntes },
      depois: d,
    });
  });
}

/** Acabou a borda de catupiry: some do pedido até voltar, sem mexer no cadastro. */
export async function definirDisponivelComplemento(db: Db, ator: Ator, complementoId: string, disponivel: boolean) {
  exigir(ator, 'pr_disp');
  await db.transaction().execute(async (trx) => {
    const r = await trx.updateTable('complemento').set({ disponivel }).where('id', '=', complementoId).executeTakeFirst();
    if (!r.numUpdatedRows) throw naoEncontrado('Borda ou adicional');
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'complemento.disponibilidade', entidade: 'complemento', entidade_id: complementoId, depois: { disponivel } });
  });
}
