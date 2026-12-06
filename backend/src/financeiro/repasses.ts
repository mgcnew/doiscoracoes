import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, existe, semPermissao } from '../erros.ts';

const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');
const exigirAcessoTotal = (ator: Ator) => {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários fazem esta operação');
};

export interface Disponivel {
  /** Recebido e sob guarda do restaurante (FIN-060). */
  recebido: number;
  repassado: number;
  /** Pode ficar negativo quando a taxa foi tirada depois de repassada (I-7). */
  disponivel: number;
}

/**
 * FIN-060, seção 5.5: por categoria, o que foi atribuído a serviço e gorjeta em pagamentos que
 * estão com o restaurante, menos o que já foi repassado. Dinheiro ou Pix ainda com o entregador
 * não conta até ele repassar tudo daquele pagamento (FIN-053). Pagamento desfeito não conta. O
 * serviço de uma conta cuja taxa foi removida deixa de contar (FIN-063).
 */
export async function disponivelParaRepasse(db: Kysely<Database>): Promise<Record<'servico' | 'gorjeta', Disponivel>> {
  const r = await db
    .selectFrom('pagamento as pg')
    .leftJoin('comanda as c', 'c.id', 'pg.comanda_id')
    .leftJoin('pedido as pe', 'pe.id', 'pg.pedido_id')
    .select([
      sql<number>`coalesce(sum(pg.servico_centavos) filter (where coalesce(c.servico_removido_em, pe.servico_removido_em) is null), 0)::int`.as('servico'),
      sql<number>`coalesce(sum(pg.gorjeta_centavos), 0)::int`.as('gorjeta'),
    ])
    .where('pg.reverte_id', 'is', null)
    .where((eb) => eb.not(eb.exists(eb.selectFrom('pagamento as rv').select('rv.id').whereRef('rv.reverte_id', '=', 'pg.id'))))
    .where((eb) =>
      eb.or([
        eb('pg.destino', '<>', 'entregador'),
        eb('pg.valor_centavos', '<=', eb.selectFrom('repasse_item as ri').select(sql<number>`coalesce(sum(ri.valor_centavos), 0)`.as('s')).whereRef('ri.pagamento_id', '=', 'pg.id')),
      ]),
    )
    .executeTakeFirstOrThrow();
  const feitos = await db.selectFrom('repasse_funcionario').select(['categoria', sql<number>`sum(valor_centavos)::int`.as('v')]).groupBy('categoria').execute();
  const repassado = (c: 'servico' | 'gorjeta') => feitos.find((f) => f.categoria === c)?.v ?? 0;
  return {
    servico: { recebido: r.servico, repassado: repassado('servico'), disponivel: r.servico - repassado('servico') },
    gorjeta: { recebido: r.gorjeta, repassado: repassado('gorjeta'), disponivel: r.gorjeta - repassado('gorjeta') },
  };
}

export async function situacaoDosRepasses(db: Kysely<Database>, ator: Ator) {
  if (!pode(ator, 'fin_ver')) throw semPermissao('Você não tem acesso ao financeiro');
  const historico = await db
    .selectFrom('repasse_funcionario as r')
    .innerJoin('pessoa as p', 'p.id', 'r.pessoa_id')
    .innerJoin('pessoa as a', 'a.id', 'r.autor_id')
    .select(['r.id', 'r.categoria', 'r.valor_centavos', 'r.origem', 'r.lancado_em', 'p.nome as pessoa', 'a.nome as autor'])
    .orderBy('r.lancado_em', 'desc')
    .limit(30)
    .execute();
  const adiantamentos = await db
    .selectFrom('adiantamento as ad')
    .innerJoin('pessoa as p', 'p.id', 'ad.pessoa_id')
    .select(['ad.pessoa_id', 'p.nome', sql<number>`sum(case when ad.tipo in ('adiantamento', 'consumo') then ad.valor_centavos else -ad.valor_centavos end)::int`.as('saldo')])
    .groupBy(['ad.pessoa_id', 'p.nome'])
    .execute();
  return {
    ...(await disponivelParaRepasse(db)),
    historico: historico.map((h) => ({ id: h.id, categoria: h.categoria, valor: h.valor_centavos, origem: h.origem, em: h.lancado_em, pessoa: h.pessoa, autor: h.autor })),
    adiantamentos: adiantamentos.filter((a) => a.saldo !== 0).map((a) => ({ pessoaId: a.pessoa_id, nome: a.nome, saldo: a.saldo })),
  };
}

const origemSchema = {
  origem: z.enum(['caixa', 'conta']),
  contaId: z.uuid().nullish(),
};

export const repasseFuncionarioSchema = z
  .object({ chave: z.string().trim().min(8).max(100), categoria: z.enum(['servico', 'gorjeta']), pessoaId: z.uuid(), valor: z.number().int().positive(), ...origemSchema })
  .refine((r) => r.origem === 'caixa' || r.contaId, { message: 'Escolha a conta', path: ['contaId'] });

async function saidaDoCaixa(trx: Kysely<Database>, ator: Ator, tipo: 'repasse_funcionario' | 'adiantamento', valor: number, descricao: string, pessoaId: string, instante: Date) {
  const turno = await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
  if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para pagar em dinheiro', 409);
  return (
    await trx
      .insertInto('movimento_caixa')
      .values({ turno_id: turno.id, tipo, valor_centavos: -valor, descricao, pessoa_id: pessoaId, autor_id: ator.id, ocorrido_em: instante })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;
}

/**
 * FIN-059, FIN-060: repasse manual, depois do pagamento real, nunca acima do disponível da
 * categoria. A trava da categoria faz duas tentativas simultâneas entrarem uma de cada vez: a
 * segunda vê o disponível já reduzido (critério 15).
 */
export async function repassarAoFuncionario(db: Db, ator: Ator, entrada: z.input<typeof repasseFuncionarioSchema>, instante = new Date()) {
  exigirAcessoTotal(ator);
  const d = repasseFuncionarioSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    await sql`select pg_advisory_xact_lock(hashtext(${`repasse_funcionario:${d.categoria}`}))`.execute(trx);
    if (await trx.selectFrom('repasse_funcionario').select('id').where('chave', '=', d.chave).executeTakeFirst()) return;
    const p = await trx.selectFrom('pessoa').select('nome').where('id', '=', d.pessoaId).executeTakeFirst();
    if (!p) throw new ErroDeRegra('pessoa_invalida', 'Funcionário não encontrado');
    const disp = (await disponivelParaRepasse(trx))[d.categoria].disponivel;
    if (d.valor > disp) {
      const nome = d.categoria === 'servico' ? 'taxa de serviço' : 'gorjeta';
      throw new ErroDeRegra('acima_do_disponivel', disp > 0 ? `Só ${reais(disp)} de ${nome} estão disponíveis para repasse` : `Não há ${nome} disponível para repasse`, 409);
    }
    const nomeCat = d.categoria === 'servico' ? 'taxa de serviço' : 'gorjeta';
    const movimento = d.origem === 'caixa' ? await saidaDoCaixa(trx, ator, 'repasse_funcionario', d.valor, `Repasse de ${nomeCat} a ${p.nome}`, d.pessoaId, instante) : null;
    const { id } = await trx
      .insertInto('repasse_funcionario')
      .values({ chave: d.chave, categoria: d.categoria, pessoa_id: d.pessoaId, valor_centavos: d.valor, origem: d.origem, conta_id: d.origem === 'conta' ? existe(d.contaId, 'Conta financeira') : null, movimento_caixa_id: movimento, autor_id: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'repasse_funcionario.criar', entidade: 'repasse_funcionario', entidade_id: id, depois: { ...d, disponivelAntes: disp } });
  });
}

export const adiantamentoSchema = z
  .object({ chave: z.string().trim().min(8).max(100), pessoaId: z.uuid(), valor: z.number().int().positive(), motivo: z.string().trim().min(1), ...origemSchema })
  .refine((r) => r.origem === 'caixa' || r.contaId, { message: 'Escolha a conta', path: ['contaId'] });

/** FIN-011: adiantamento a funcionário, pelo caixa ou por uma conta; sem folha automática. */
export async function adiantar(db: Db, ator: Ator, entrada: z.input<typeof adiantamentoSchema>, instante = new Date()) {
  exigirAcessoTotal(ator);
  const d = adiantamentoSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    if (await trx.selectFrom('adiantamento').select('id').where('chave', '=', d.chave).executeTakeFirst()) return;
    const p = await trx.selectFrom('pessoa').select('nome').where('id', '=', d.pessoaId).executeTakeFirst();
    if (!p) throw new ErroDeRegra('pessoa_invalida', 'Funcionário não encontrado');
    const movimento = d.origem === 'caixa' ? await saidaDoCaixa(trx, ator, 'adiantamento', d.valor, `Adiantamento a ${p.nome}: ${d.motivo}`, d.pessoaId, instante) : null;
    const { id } = await trx
      .insertInto('adiantamento')
      .values({ chave: d.chave, pessoa_id: d.pessoaId, tipo: 'adiantamento', valor_centavos: d.valor, motivo: d.motivo, origem: d.origem, conta_id: d.origem === 'conta' ? existe(d.contaId, 'Conta financeira') : null, movimento_caixa_id: movimento, autor_id: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'adiantamento.criar', entidade: 'adiantamento', entidade_id: id, motivo: d.motivo, depois: d });
  });
}

export const acertoSchema = z.object({ chave: z.string().trim().min(8).max(100), pessoaId: z.uuid(), valor: z.number().int().positive(), motivo: z.string().trim().min(1) });

/** FIN-011: acerto manual do adiantamento (descontado no pagamento, devolvido), até o saldo. */
export async function acertarAdiantamento(db: Db, ator: Ator, entrada: z.input<typeof acertoSchema>) {
  exigirAcessoTotal(ator);
  const d = acertoSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    if (await trx.selectFrom('adiantamento').select('id').where('chave', '=', d.chave).executeTakeFirst()) return;
    await trx.selectFrom('pessoa').select('id').where('id', '=', d.pessoaId).forUpdate().executeTakeFirst();
    const { saldo } = await trx
      .selectFrom('adiantamento')
      .select(sql<number>`coalesce(sum(case when tipo in ('adiantamento', 'consumo') then valor_centavos else -valor_centavos end), 0)::int`.as('saldo'))
      .where('pessoa_id', '=', d.pessoaId)
      .executeTakeFirstOrThrow();
    if (d.valor > saldo) throw new ErroDeRegra('maior_que_saldo', saldo ? `O saldo de adiantamento é ${reais(saldo)}` : 'Não há adiantamento em aberto', 409);
    const { id } = await trx
      .insertInto('adiantamento')
      .values({ chave: d.chave, pessoa_id: d.pessoaId, tipo: 'acerto', valor_centavos: d.valor, motivo: d.motivo, autor_id: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'adiantamento.acertar', entidade: 'adiantamento', entidade_id: id, motivo: d.motivo, depois: d });
  });
}
