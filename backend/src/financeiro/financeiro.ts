import { sql, type Kysely, type Selectable } from 'kysely';
import { z } from 'zod';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { horaLocal } from '../catalogo/preco.ts';
import type { Db } from '../db/index.ts';
import type { ContaPagarTable, Database } from '../db/schema.ts';
import { ErroDeRegra, existe, naoEncontrado, semPermissao } from '../erros.ts';
import { parametro } from '../pedidos/pedidos.ts';
import { dividirParcelas, mesSeguinte } from './parcelas.ts';

const texto = z.string().trim().min(1);
const opcional = z.string().trim().nullish().transform((v) => v || null);
const data = z.iso.date();
const chave = z.string().trim().min(8).max(100);
const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');

const exigirVer = (ator: Ator) => {
  if (!pode(ator, 'fin_ver')) throw semPermissao('Você não tem acesso ao financeiro');
};
const exigirAcessoTotal = (ator: Ator) => {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários fazem esta operação');
};

// ── Contas financeiras (FIN-013, FIN-014) ──────────────────────────────────

export interface ContaFinanceira {
  id: string;
  nome: string;
  tipo: 'banco' | 'maquininha' | 'outra';
  recebePix: boolean;
  recebeMaquininha: boolean;
  /** Banco do selo da tela (ex.: "nubank"), ou null. */
  banco: string | null;
  saldoInicial: number;
  saldoInicialEm: string;
  /** Saldo inicial mais tudo o que o sistema registrou nesta conta. */
  saldoCalculado: number;
  ultimoInformado: { valor: number; por: string; em: Date } | null;
}

export interface LinhaExtrato {
  em: Date;
  descricao: string;
  valor: number;
}

/**
 * Extrato calculado (FIN-014): lançamentos manuais, contas pagas e fiado recebido nesta conta e,
 * na conta que recebe o Pix (seção 5.2), o Pix direto do cliente, o Pix repassado pelo entregador,
 * a remuneração paga no Pix e a devolução no Pix. Na conta da maquininha, as vendas entram na hora
 * e saem quando o repasse é conciliado (FIN-015); a conta onde o repasse caiu recebe o creditado.
 */
async function extratoDe(db: Kysely<Database>, conta: { id: string; recebe_pix: boolean; recebe_maquininha: boolean; saldo_inicial_em: string }): Promise<LinhaExtrato[]> {
  const desde = sql<Date>`${conta.saldo_inicial_em}::date`;
  const nada = async (): Promise<LinhaExtrato[]> => [];
  // Cada origem é uma consulta independente: correm juntas, em vez de uma esperar a outra.
  const partes = await Promise.all([
    db
      .selectFrom('lancamento_conta')
      .select(['ocorrido_em', 'descricao', 'valor_centavos'])
      .where('conta_id', '=', conta.id)
      .execute()
      .then((r) => r.map((l) => ({ em: l.ocorrido_em, descricao: l.descricao, valor: l.valor_centavos }))),
    db
      .selectFrom('conta_pagar_pagamento as p')
      .innerJoin('conta_pagar as c', 'c.id', 'p.conta_pagar_id')
      .select(['p.lancado_em', 'p.valor_centavos', 'c.fornecedor', 'p.reverte_id'])
      .where('p.conta_id', '=', conta.id)
      .execute()
      .then((r) => r.map((p) => ({ em: p.lancado_em, descricao: `${p.reverte_id ? 'Desfeito: ' : ''}Pagamento, ${p.fornecedor}`, valor: -p.valor_centavos }))),
    db
      .selectFrom('conta_receber_recebimento as r')
      .innerJoin('conta_receber as c', 'c.id', 'r.conta_receber_id')
      .select(['r.recebido_em', 'r.valor_centavos', 'c.cliente_nome'])
      .where('r.conta_id', '=', conta.id)
      .execute()
      .then((r) => r.map((x) => ({ em: x.recebido_em, descricao: `Fiado recebido, ${x.cliente_nome}`, valor: x.valor_centavos }))),
    conta.recebe_pix
      ? db
          .selectFrom('pagamento')
          .select(['ocorrido_em', 'valor_centavos'])
          .where('destino', '=', 'conta')
          .where('ocorrido_em', '>=', desde)
          .execute()
          .then((r) => r.map((p) => ({ em: p.ocorrido_em, descricao: p.valor_centavos > 0 ? 'Pix de cliente' : 'Pix de cliente desfeito', valor: p.valor_centavos })))
      : nada(),
    conta.recebe_pix
      ? db
          .selectFrom('repasse_entregador as r')
          .innerJoin('pessoa', 'pessoa.id', 'r.entregador_id')
          .select(['r.ocorrido_em', 'r.valor_centavos', 'pessoa.nome'])
          .where('r.meio', '=', 'conta')
          .where('r.ocorrido_em', '>=', desde)
          .execute()
          .then((r) => r.map((x) => ({ em: x.ocorrido_em, descricao: `Pix repassado por ${x.nome}`, valor: x.valor_centavos })))
      : nada(),
    conta.recebe_pix
      ? db
          .selectFrom('remuneracao_lancamento')
          .select(['lancado_em', 'valor_centavos'])
          .where('tipo', '=', 'pagamento')
          .where('meio', '=', 'pix')
          .where('lancado_em', '>=', desde)
          .execute()
          .then((r) => r.map((x) => ({ em: x.lancado_em, descricao: 'Remuneração de entregador no Pix', valor: -x.valor_centavos })))
      : nada(),
    conta.recebe_pix
      ? db
          .selectFrom('devolucao')
          .select(['confirmado_em', 'valor_centavos'])
          .where('meio', '=', 'pix')
          .where('confirmado_em', 'is not', null)
          .where('confirmado_em', '>=', desde)
          .execute()
          .then((r) => r.flatMap((d) => (d.confirmado_em ? [{ em: d.confirmado_em, descricao: 'Devolução ao cliente no Pix', valor: -d.valor_centavos }] : [])))
      : nada(),
    conta.recebe_maquininha
      ? db
          .selectFrom('pagamento')
          .select(['ocorrido_em', 'valor_centavos', 'meio'])
          .where('destino', '=', 'maquininha')
          .where('ocorrido_em', '>=', desde)
          .execute()
          .then((r) => r.map((p) => ({ em: p.ocorrido_em, descricao: `${p.valor_centavos > 0 ? 'Venda' : 'Venda desfeita'} na maquininha (${p.meio})`, valor: p.valor_centavos })))
      : nada(),
    conta.recebe_maquininha
      ? db
          .selectFrom('repasse_entregador as r')
          .innerJoin('pessoa', 'pessoa.id', 'r.entregador_id')
          .select(['r.ocorrido_em', 'r.valor_centavos', 'pessoa.nome'])
          .where('r.meio', '=', 'maquininha')
          .where('r.ocorrido_em', '>=', desde)
          .execute()
          .then((r) => r.map((x) => ({ em: x.ocorrido_em, descricao: `Pix na maquininha, repasse de ${x.nome}`, valor: x.valor_centavos })))
      : nada(),
    conta.recebe_maquininha
      ? db
          .selectFrom('conciliacao_maquininha as c')
          .innerJoin('conciliacao_item as i', 'i.conciliacao_id', 'c.id')
          .select(['c.lancado_em', sql<number>`sum(i.valor_centavos)::int`.as('valor')])
          .groupBy(['c.id', 'c.lancado_em'])
          .execute()
          .then((r) => r.map((c) => ({ em: c.lancado_em, descricao: 'Repasse da operadora conciliado', valor: -c.valor })))
      : nada(),
    db
      .selectFrom('conciliacao_maquininha')
      .select(['lancado_em', 'creditado_centavos', 'taxa_centavos'])
      .where('conta_destino_id', '=', conta.id)
      .execute()
      .then((r) => r.map((c) => ({ em: c.lancado_em, descricao: `Repasse da maquininha${c.taxa_centavos ? ` (taxa ${reais(c.taxa_centavos)})` : ''}`, valor: c.creditado_centavos }))),
    db
      .selectFrom('repasse_funcionario')
      .select(['lancado_em', 'valor_centavos', 'categoria'])
      .where('conta_id', '=', conta.id)
      .execute()
      .then((r) => r.map((x) => ({ em: x.lancado_em, descricao: `Repasse de ${x.categoria === 'servico' ? 'taxa de serviço' : 'gorjeta'} a funcionário`, valor: -x.valor_centavos }))),
    db
      .selectFrom('adiantamento')
      .select(['lancado_em', 'valor_centavos'])
      .where('conta_id', '=', conta.id)
      .where('tipo', '=', 'adiantamento')
      .execute()
      .then((r) => r.map((a) => ({ em: a.lancado_em, descricao: 'Adiantamento a funcionário', valor: -a.valor_centavos }))),
  ]);
  return partes.flat().sort((a, b) => b.em.getTime() - a.em.getTime());
}

export async function listarContasFinanceiras(db: Kysely<Database>, ator: Ator): Promise<Array<ContaFinanceira & { extrato: LinhaExtrato[] }>> {
  exigirVer(ator);
  const contas = await db.selectFrom('conta_financeira').selectAll().where('ativa', '=', true).orderBy('criada_em').execute();
  return Promise.all(
    contas.map(async (c) => {
      const extrato = await extratoDe(db, c);
      const informado = await db
        .selectFrom('saldo_informado')
        .innerJoin('pessoa', 'pessoa.id', 'saldo_informado.informado_por')
        .select(['valor_centavos', 'pessoa.nome', 'informado_em'])
        .where('conta_id', '=', c.id)
        .orderBy('informado_em', 'desc')
        .limit(1)
        .executeTakeFirst();
      return {
        id: c.id,
        nome: c.nome,
        tipo: c.tipo,
        recebePix: c.recebe_pix,
        recebeMaquininha: c.recebe_maquininha,
        banco: c.banco,
        saldoInicial: c.saldo_inicial_centavos,
        saldoInicialEm: c.saldo_inicial_em,
        saldoCalculado: c.saldo_inicial_centavos + extrato.reduce((t, l) => t + l.valor, 0),
        ultimoInformado: informado ? { valor: informado.valor_centavos, por: informado.nome, em: informado.informado_em } : null,
        extrato: extrato.slice(0, 30),
      };
    }),
  );
}

export const contaFinanceiraSchema = z.object({
  nome: texto,
  tipo: z.enum(['banco', 'maquininha', 'outra']),
  saldoInicial: z.number().int(),
  saldoInicialEm: data,
  recebePix: z.boolean().default(false),
  /** A conta interna da maquininha: recebe as vendas na hora e repassa na conciliação (FIN-015). */
  recebeMaquininha: z.boolean().default(false),
  /** Só para o selo da tela (sigla e cor do banco). */
  banco: z.string().regex(/^[a-z0-9]{1,30}$/).nullish(),
});

/** Troca o banco do selo de uma conta (só aparência). Proprietários, como o cadastro. */
export async function definirBancoDaConta(db: Db, ator: Ator, contaId: string, entrada: unknown): Promise<void> {
  exigirAcessoTotal(ator);
  const { banco } = z.object({ banco: z.string().regex(/^[a-z0-9]{1,30}$/).nullable() }).parse(entrada);
  await db.transaction().execute(async (trx) => {
    const c = await trx.selectFrom('conta_financeira').select(['banco']).where('id', '=', contaId).executeTakeFirst();
    if (!c) throw naoEncontrado('Conta');
    await trx.updateTable('conta_financeira').set({ banco }).where('id', '=', contaId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_financeira.banco', entidade: 'conta_financeira', entidade_id: contaId, antes: { banco: c.banco }, depois: { banco } });
  });
}

/** FIN-014: só os proprietários criam contas e definem o saldo inicial. */
export async function criarContaFinanceira(db: Db, ator: Ator, entrada: z.input<typeof contaFinanceiraSchema>) {
  exigirAcessoTotal(ator);
  const d = contaFinanceiraSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    if (await trx.selectFrom('conta_financeira').select('id').where('nome', '=', d.nome).executeTakeFirst()) throw new ErroDeRegra('nome_repetido', 'Já existe uma conta com esse nome', 409);
    if (d.recebePix) await trx.updateTable('conta_financeira').set({ recebe_pix: false }).where('recebe_pix', '=', true).execute();
    if (d.recebeMaquininha) await trx.updateTable('conta_financeira').set({ recebe_maquininha: false }).where('recebe_maquininha', '=', true).execute();
    const { id } = await trx
      .insertInto('conta_financeira')
      .values({ nome: d.nome, tipo: d.tipo, saldo_inicial_centavos: d.saldoInicial, saldo_inicial_em: d.saldoInicialEm, recebe_pix: d.recebePix, recebe_maquininha: d.recebeMaquininha, banco: d.banco ?? null, criada_por: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_financeira.criar', entidade: 'conta_financeira', entidade_id: id, depois: d });
    return { id };
  });
}

/** O saldo do extrato do banco, digitado por alguém: fica ao lado do calculado, sem substituir. */
export async function informarSaldo(db: Db, ator: Ator, contaId: string, valor: number): Promise<void> {
  exigirVer(ator);
  const v = z.number().int().parse(valor);
  const c = await db.selectFrom('conta_financeira').select('id').where('id', '=', contaId).executeTakeFirst();
  if (!c) throw naoEncontrado('Conta');
  // LOG-001: informar o saldo do banco também fica registrado.
  await db.transaction().execute(async (trx) => {
    await trx.insertInto('saldo_informado').values({ conta_id: contaId, valor_centavos: v, informado_por: ator.id }).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_financeira.saldo', entidade: 'conta_financeira', entidade_id: contaId, depois: { saldo: v } });
  });
}

export const transferenciaSchema = z.object({ de: z.uuid(), para: z.uuid(), valor: z.number().int().positive(), descricao: opcional });

/** FIN-013: uma operação, saída e entrada ligadas; não é receita nem despesa. */
export async function transferir(db: Db, ator: Ator, entrada: z.input<typeof transferenciaSchema>): Promise<void> {
  exigirAcessoTotal(ator);
  const d = transferenciaSchema.parse(entrada);
  if (d.de === d.para) throw new ErroDeRegra('mesma_conta', 'Escolha contas diferentes');
  await db.transaction().execute(async (trx) => {
    const contas = await trx.selectFrom('conta_financeira').select(['id', 'nome']).where('id', 'in', [d.de, d.para]).execute();
    const de = contas.find((c) => c.id === d.de);
    const para = contas.find((c) => c.id === d.para);
    if (!de || !para) throw naoEncontrado('Conta');
    const transferencia = crypto.randomUUID();
    const desc = d.descricao ? `, ${d.descricao}` : '';
    await trx
      .insertInto('lancamento_conta')
      .values([
        { conta_id: de.id, tipo: 'transferencia', valor_centavos: -d.valor, descricao: `Transferência para ${para.nome}${desc}`, transferencia_id: transferencia, autor_id: ator.id },
        { conta_id: para.id, tipo: 'transferencia', valor_centavos: d.valor, descricao: `Transferência de ${de.nome}${desc}`, transferencia_id: transferencia, autor_id: ator.id },
      ])
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_financeira.transferir', entidade: 'lancamento_conta', entidade_id: transferencia, depois: d });
  });
}

export const retiradaSchema = z
  .object({ origem: z.enum(['conta', 'caixa']).default('conta'), contaId: z.uuid().nullish(), pessoaId: z.uuid(), valor: z.number().int().positive(), motivo: texto })
  .refine((r) => r.origem === 'caixa' || r.contaId, { message: 'Escolha a conta', path: ['contaId'] });

/** FIN-012: retirada pessoal de um proprietário, de uma conta ou do caixa; fora da despesa operacional. */
export async function retiradaPessoal(db: Db, ator: Ator, entrada: z.input<typeof retiradaSchema>, instante = new Date()): Promise<void> {
  exigirAcessoTotal(ator);
  const d = retiradaSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const p = await trx.selectFrom('pessoa').select(['nome', 'perfil']).where('id', '=', d.pessoaId).executeTakeFirst();
    if (!p || p.perfil !== 'proprietario') throw new ErroDeRegra('pessoa_invalida', 'Retirada pessoal é de um proprietário');
    const descricao = `Retirada pessoal de ${p.nome}: ${d.motivo}`;
    let id: string;
    if (d.origem === 'caixa') {
      const turno = await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
      if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para retirar dinheiro', 409);
      id = (
        await trx
          .insertInto('movimento_caixa')
          .values({ turno_id: turno.id, tipo: 'retirada_pessoal', valor_centavos: -d.valor, descricao, pessoa_id: d.pessoaId, autor_id: ator.id, ocorrido_em: instante })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    } else {
      id = (
        await trx
          .insertInto('lancamento_conta')
          .values({ conta_id: existe(d.contaId, 'Conta financeira'), tipo: 'retirada_pessoal', valor_centavos: -d.valor, descricao, pessoa_id: d.pessoaId, autor_id: ator.id })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    }
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_financeira.retirada', entidade: d.origem === 'caixa' ? 'movimento_caixa' : 'lancamento_conta', entidade_id: id, motivo: d.motivo, depois: d });
  });
}

export const ajusteSaldoSchema = z.object({ valor: z.number().int().refine((v) => v !== 0), motivo: texto });

/** FIN-014: ajuste do saldo calculado só por proprietário, com justificativa. */
export async function ajustarSaldo(db: Db, ator: Ator, contaId: string, entrada: z.input<typeof ajusteSaldoSchema>): Promise<void> {
  exigirAcessoTotal(ator);
  const d = ajusteSaldoSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const { id } = await trx
      .insertInto('lancamento_conta')
      .values({ conta_id: contaId, tipo: 'ajuste', valor_centavos: d.valor, descricao: `Ajuste: ${d.motivo}`, autor_id: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_financeira.ajuste', entidade: 'lancamento_conta', entidade_id: id, motivo: d.motivo, depois: d });
  });
}

// ── Contas a pagar (FIN-017, C-Q08) ────────────────────────────────────────

export interface ContaPagar {
  id: string;
  fornecedor: string;
  descricao: string | null;
  categoria: string;
  valor: number;
  vencimento: string;
  parcela: number;
  parcelas: number;
  linhaDigitavel: string | null;
  recorrente: boolean;
  pago: number;
  restante: number;
  /** Data do último pagamento quando quitada. */
  quitadaEm: string | null;
  vencida: boolean;
  pagamentos: Array<{ id: string; valor: number; pagoEm: string; origem: 'conta' | 'caixa' | 'desconto'; conta: string | null; autor: string; desfeito: boolean; reversao: boolean }>;
  /** FUN-002: a conta de salário deste funcionário (FUN-004: paga-se pelo "Pagar salário"). */
  funcionarioId: string | null;
}

/**
 * `filtro.vencimento`: só as que vencem no intervalo (fim exclusivo). `filtro.relevantesDesde`: as
 * ainda com algo a pagar, mais as que tiveram pagamento desde a data (o resto do histórico não vem).
 */
export async function carregarContasPagar(
  db: Kysely<Database>,
  ids: string[] | null,
  hoje: string,
  filtro: { vencimento?: { de: string; ate: string }; relevantesDesde?: string } = {},
): Promise<ContaPagar[]> {
  let q = db.selectFrom('conta_pagar as cp').selectAll('cp').where('cp.cancelada_em', 'is', null).orderBy('cp.vencimento').orderBy('cp.fornecedor');
  if (ids) q = q.where('cp.id', 'in', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  if (filtro.vencimento) q = q.where('cp.vencimento', '>=', filtro.vencimento.de).where('cp.vencimento', '<', filtro.vencimento.ate);
  if (filtro.relevantesDesde) {
    const desde = filtro.relevantesDesde;
    q = q.where((eb) =>
      eb.or([
        eb('cp.valor_centavos', '>', sql<number>`coalesce((select sum(valor_centavos) from conta_pagar_pagamento where conta_pagar_id = cp.id), 0)`),
        eb.exists(eb.selectFrom('conta_pagar_pagamento as pp').select('pp.id').whereRef('pp.conta_pagar_id', '=', 'cp.id').where('pp.pago_em', '>=', desde)),
      ]),
    );
  }
  const contas = await q.execute();
  if (!contas.length) return [];
  const pags = await db
    .selectFrom('conta_pagar_pagamento as p')
    .innerJoin('pessoa', 'pessoa.id', 'p.autor_id')
    .leftJoin('conta_financeira as cf', 'cf.id', 'p.conta_id')
    .select(['p.id', 'p.conta_pagar_id', 'p.valor_centavos', 'p.pago_em', 'p.origem', 'cf.nome as conta', 'pessoa.nome as autor', 'p.reverte_id'])
    .where('p.conta_pagar_id', 'in', contas.map((c) => c.id))
    .orderBy('p.lancado_em')
    .execute();
  const desfeitos = new Set(pags.map((p) => p.reverte_id).filter(Boolean));
  const porConta = new Map<string, typeof pags>();
  for (const p of pags) porConta.set(p.conta_pagar_id, [...(porConta.get(p.conta_pagar_id) ?? []), p]);
  return contas.map((c) => {
    const meus = porConta.get(c.id) ?? [];
    const pago = meus.reduce((t, p) => t + p.valor_centavos, 0);
    const vivos = meus.filter((p) => !p.reverte_id && !desfeitos.has(p.id));
    return {
      id: c.id,
      fornecedor: c.fornecedor,
      descricao: c.descricao,
      categoria: c.categoria,
      valor: c.valor_centavos,
      vencimento: c.vencimento,
      parcela: c.parcela,
      parcelas: c.parcelas,
      linhaDigitavel: c.linha_digitavel,
      recorrente: c.recorrente,
      pago,
      restante: c.valor_centavos - pago,
      quitadaEm: pago >= c.valor_centavos ? (vivos.at(-1)?.pago_em ?? null) : null,
      vencida: pago < c.valor_centavos && c.vencimento < hoje,
      pagamentos: meus.map((p) => ({ id: p.id, valor: p.valor_centavos, pagoEm: p.pago_em, origem: p.origem, conta: p.conta, autor: p.autor, desfeito: desfeitos.has(p.id), reversao: !!p.reverte_id })),
      funcionarioId: c.funcionario_id,
    };
  });
}

/** Em aberto (vencidas continuam no total, FIN-017) e as quitadas nos últimos 30 dias. */
export async function listarContasPagar(db: Kysely<Database>, ator: Ator, instante = new Date()): Promise<ContaPagar[]> {
  exigirVer(ator);
  const hoje = horaLocal(instante).data;
  const corte = mesSeguinte(...(hoje.split('-').map(Number) as [number, number, number]), -1);
  // O banco já traz só as abertas e as pagas no último mês; o filtro abaixo confere a quitação.
  const todas = await carregarContasPagar(db, null, hoje, { relevantesDesde: corte });
  return todas.filter((c) => c.restante > 0 || (c.quitadaEm ?? '') >= corte);
}

export const contaPagarSchema = z.object({
  fornecedor: texto,
  descricao: opcional,
  categoria: texto,
  valor: z.number().int().positive(),
  vencimento: data,
  parcelas: z.number().int().min(1).max(48).default(1),
  linhaDigitavel: opcional,
  recorrente: z.boolean().default(false),
  /** Já existe conta igual (fornecedor, valor, vencimento) e a pessoa confirmou que é outra. */
  confirmarDuplicada: z.boolean().default(false),
});

/** Nova conta a pagar, em parcelas (C-Q08). Conta igual já lançada pede confirmação (FIN-017). */
export async function criarContaPagar(db: Db, ator: Ator, entrada: z.input<typeof contaPagarSchema>, instante = new Date()): Promise<ContaPagar[]> {
  exigirVer(ator);
  const d = contaPagarSchema.parse(entrada);
  if (d.recorrente && d.parcelas > 1) throw new ErroDeRegra('dados_invalidos', 'Conta recorrente não é parcelada');
  const partes = dividirParcelas(d.valor, d.parcelas, d.vencimento);
  const ids = await db.transaction().execute(async (trx) => {
    if (!d.confirmarDuplicada) {
      const igual = await trx
        .selectFrom('conta_pagar')
        .select('id')
        .where(sql<boolean>`lower(fornecedor) = lower(${d.fornecedor})`)
        .where('valor_centavos', '=', existe(partes[0], 'Parcela').valor)
        .where('vencimento', '=', existe(partes[0], 'Parcela').vencimento)
        .where('cancelada_em', 'is', null)
        .executeTakeFirst();
      if (igual) throw new ErroDeRegra('possivel_duplicada', 'Já existe uma conta deste fornecedor com o mesmo valor e vencimento. É outra conta?', 409);
    }
    const grupo = crypto.randomUUID();
    const linhas = await trx
      .insertInto('conta_pagar')
      .values(
        partes.map((p, i) => ({
          fornecedor: d.fornecedor,
          descricao: d.descricao,
          categoria: d.categoria,
          valor_centavos: p.valor,
          vencimento: p.vencimento,
          grupo_id: grupo,
          parcela: i + 1,
          parcelas: partes.length,
          linha_digitavel: i === 0 ? d.linhaDigitavel : null,
          recorrente: d.recorrente,
          criada_por: ator.id,
        })),
      )
      .returning('id')
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_pagar.criar', entidade: 'conta_pagar', entidade_id: grupo, depois: { ...d, parcelas: partes } });
    return linhas.map((l) => l.id);
  });
  return carregarContasPagar(db, ids, horaLocal(instante).data);
}

export const pagarContaSchema = z.object({
  chave,
  valor: z.number().int().positive(),
  pagoEm: data,
  origem: z.enum(['conta', 'caixa']),
  contaId: z.uuid().nullish(),
});

/**
 * Lança um pagamento numa conta já travada (`for update`): confere o que falta, tira do caixa ou da
 * conta e, na recorrente quitada, cria o mês seguinte. Usado pelo "Marcar como paga" e pelo
 * "Pagar salário" (FUN-004).
 */
export async function lancarPagamentoConta(trx: Kysely<Database>, ator: Ator, c: Selectable<ContaPagarTable>, d: z.output<typeof pagarContaSchema>, instante: Date): Promise<string> {
  const [atual] = await carregarContasPagar(trx, [c.id], horaLocal(instante).data);
  if (!atual || d.valor > atual.restante) throw new ErroDeRegra('maior_que_restante', `Falta pagar ${reais(atual?.restante ?? 0)}`, 409);
  let movimentoId: string | null = null;
  if (d.origem === 'caixa') {
    const turno = await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
    if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para pagar em dinheiro', 409);
    movimentoId = (
      await trx
        .insertInto('movimento_caixa')
        .values({ turno_id: turno.id, tipo: 'despesa', valor_centavos: -d.valor, descricao: c.fornecedor, categoria: c.categoria, autor_id: ator.id, ocorrido_em: instante })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
  }
  const { id } = await trx
    .insertInto('conta_pagar_pagamento')
    .values({ chave: d.chave, conta_pagar_id: c.id, valor_centavos: d.valor, pago_em: d.pagoEm, origem: d.origem, conta_id: d.origem === 'conta' ? existe(d.contaId, 'Conta financeira') : null, movimento_caixa_id: movimentoId, autor_id: ator.id })
    .returning('id')
    .executeTakeFirstOrThrow();
  if (c.recorrente && d.valor === atual.restante) {
    const [a, m, dia] = c.vencimento.split('-').map(Number) as [number, number, number];
    const proximo = mesSeguinte(a, m, dia, 1);
    const existe = await trx.selectFrom('conta_pagar').select('id').where('grupo_id', '=', c.grupo_id).where('vencimento', '=', proximo).executeTakeFirst();
    if (!existe) {
      await trx
        .insertInto('conta_pagar')
        .values({ fornecedor: c.fornecedor, descricao: c.descricao, categoria: c.categoria, valor_centavos: c.valor_centavos, vencimento: proximo, grupo_id: c.grupo_id, recorrente: true, criada_por: ator.id })
        .execute();
    }
  }
  await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_pagar.pagar', entidade: 'conta_pagar_pagamento', entidade_id: id, depois: { conta: c.id, ...d } });
  return id;
}

/**
 * FIN-017: pagamento parcial ou total, de uma conta financeira ou do caixa aberto (dinheiro sai da
 * gaveta como despesa). Nunca reescreve o valor da conta; quitada e recorrente, cria o próximo mês.
 */
export async function pagarContaPagar(db: Db, ator: Ator, contaPagarId: string, entrada: z.input<typeof pagarContaSchema>, instante = new Date()): Promise<ContaPagar> {
  exigirVer(ator);
  const d = pagarContaSchema.parse(entrada);
  if (d.origem === 'caixa' && !pode(ator, 'cx_despesa')) throw semPermissao('Você não tem permissão para pagar despesas pelo caixa');
  if (d.origem === 'conta' && !d.contaId) throw new ErroDeRegra('dados_invalidos', 'Escolha de qual conta saiu');
  const hoje = horaLocal(instante).data;
  await db.transaction().execute(async (trx) => {
    const c = await trx.selectFrom('conta_pagar').selectAll().where('id', '=', contaPagarId).forUpdate().executeTakeFirst();
    if (!c || c.cancelada_em) throw naoEncontrado('Conta a pagar');
    if (await trx.selectFrom('conta_pagar_pagamento').select('id').where('chave', '=', d.chave).executeTakeFirst()) return;
    await lancarPagamentoConta(trx, ator, c, d, instante);
  });
  return existe((await carregarContasPagar(db, [contaPagarId], hoje))[0], 'Conta a pagar');
}

/** Corrigir um pagamento de conta é lançar a reversão ligada (FIN-050, invariante 9). */
export async function desfazerPagamentoConta(db: Db, ator: Ator, pagamentoId: string, motivo: string, instante = new Date()): Promise<ContaPagar> {
  exigirVer(ator);
  const m = texto.parse(motivo);
  const contaPagarId = await db.transaction().execute(async (trx) => {
    const p = await trx.selectFrom('conta_pagar_pagamento').selectAll().where('id', '=', pagamentoId).forUpdate().executeTakeFirst();
    if (!p) throw naoEncontrado('Pagamento');
    if (p.reverte_id) throw new ErroDeRegra('nao_reversivel', 'Uma reversão não é desfeita', 409);
    if (await trx.selectFrom('conta_pagar_pagamento').select('id').where('reverte_id', '=', p.id).executeTakeFirst()) throw new ErroDeRegra('ja_revertido', 'Este pagamento já foi desfeito', 409);
    // FUN-004: o desconto no salário só é desfeito pelos proprietários, e o que ele abateu volta ao saldo do funcionário.
    if (p.origem === 'desconto' && !temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários desfazem o desconto no salário');
    let movimentoId: string | null = null;
    if (p.origem === 'caixa') {
      const turno = await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
      if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para desfazer um pagamento em dinheiro', 409);
      movimentoId = (
        await trx
          .insertInto('movimento_caixa')
          .values({ turno_id: turno.id, tipo: 'reversao', valor_centavos: p.valor_centavos, descricao: `Desfeito: pagamento de conta (${m})`, autor_id: ator.id, ocorrido_em: instante, reverte_id: p.movimento_caixa_id })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    }
    await trx
      .insertInto('conta_pagar_pagamento')
      .values({ chave: `reversao:${p.id}`, conta_pagar_id: p.conta_pagar_id, valor_centavos: -p.valor_centavos, pago_em: horaLocal(instante).data, origem: p.origem, conta_id: p.conta_id, movimento_caixa_id: movimentoId, autor_id: ator.id, reverte_id: p.id, motivo: m })
      .execute();
    if (p.origem === 'desconto') {
      const acerto = await trx.selectFrom('adiantamento').selectAll().where('conta_pagar_pagamento_id', '=', p.id).executeTakeFirst();
      if (acerto)
        await trx
          .insertInto('adiantamento')
          .values({ chave: `estorno:${acerto.id}`, pessoa_id: acerto.pessoa_id, tipo: 'acerto', valor_centavos: -acerto.valor_centavos, motivo: `Desconto no salário desfeito: ${m}`, autor_id: ator.id, estorna_id: acerto.id })
          .execute();
    }
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_pagar.desfazer', entidade: 'conta_pagar_pagamento', entidade_id: p.id, motivo: m, antes: p });
    return p.conta_pagar_id;
  });
  return existe((await carregarContasPagar(db, [contaPagarId], horaLocal(instante).data))[0], 'Conta a pagar');
}

export const edicaoContaPagarSchema = z
  .object({
    fornecedor: texto,
    descricao: opcional,
    categoria: texto,
    valor: z.number().int().positive(),
    vencimento: data,
    linhaDigitavel: opcional,
  })
  .partial();

/**
 * FNC-003 (decisão do proprietário de 08/12/2026): quem lança corrige valor, vencimento, fornecedor,
 * descrição, categoria e linha digitável enquanto a conta não tiver pagamento (nem em parte). Conta
 * paga se corrige desfazendo o pagamento antes. A conta de salário muda pela ficha do funcionário.
 */
export async function editarContaPagar(db: Db, ator: Ator, contaPagarId: string, entrada: z.input<typeof edicaoContaPagarSchema>, instante = new Date()): Promise<ContaPagar> {
  exigirVer(ator);
  const d = edicaoContaPagarSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const c = await trx.selectFrom('conta_pagar').selectAll().where('id', '=', contaPagarId).forUpdate().executeTakeFirst();
    if (!c || c.cancelada_em) throw naoEncontrado('Conta a pagar');
    if (c.funcionario_id) throw new ErroDeRegra('conta_de_salario', 'A conta de salário muda pela ficha do funcionário', 409);
    const [atual] = await carregarContasPagar(trx, [c.id], '0000-00-00');
    if (atual && atual.pago !== 0) throw new ErroDeRegra('com_pagamento', 'Esta conta tem pagamento: desfaça o pagamento antes de corrigir', 409);
    const depois = {
      ...(d.fornecedor !== undefined && { fornecedor: d.fornecedor }),
      ...(d.descricao !== undefined && { descricao: d.descricao }),
      ...(d.categoria !== undefined && { categoria: d.categoria }),
      ...(d.valor !== undefined && { valor_centavos: d.valor }),
      ...(d.vencimento !== undefined && { vencimento: d.vencimento }),
      ...(d.linhaDigitavel !== undefined && { linha_digitavel: d.linhaDigitavel }),
    };
    if (!Object.keys(depois).length) return;
    await trx.updateTable('conta_pagar').set(depois).where('id', '=', c.id).execute();
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'conta_pagar.editar',
      entidade: 'conta_pagar',
      entidade_id: c.id,
      antes: { fornecedor: c.fornecedor, descricao: c.descricao, categoria: c.categoria, valor: c.valor_centavos, vencimento: c.vencimento, linhaDigitavel: c.linha_digitavel },
      depois: d,
    });
  });
  return existe((await carregarContasPagar(db, [contaPagarId], horaLocal(instante).data))[0], 'Conta a pagar');
}

/** Cancelar só conta sem pagamento (FIN-029, por analogia): a que tem pagamento se corrige pelo desfazer. */
export async function cancelarContaPagar(db: Db, ator: Ator, contaPagarId: string, motivo: string): Promise<void> {
  exigirVer(ator);
  const m = texto.parse(motivo);
  await db.transaction().execute(async (trx) => {
    const c = await trx.selectFrom('conta_pagar').selectAll().where('id', '=', contaPagarId).forUpdate().executeTakeFirst();
    if (!c || c.cancelada_em) throw naoEncontrado('Conta a pagar');
    const [atual] = await carregarContasPagar(trx, [c.id], '0000-00-00');
    if (atual && atual.pago !== 0) throw new ErroDeRegra('com_pagamento', 'Esta conta tem pagamento: desfaça o pagamento antes', 409);
    await trx.updateTable('conta_pagar').set({ cancelada_em: new Date(), cancelada_por: ator.id, motivo_cancelamento: m }).where('id', '=', c.id).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_pagar.cancelar', entidade: 'conta_pagar', entidade_id: c.id, motivo: m, antes: c });
  });
}

// ── Despesas do mês (FIN-058, seção 5.7) ───────────────────────────────────

export async function resumoDespesas(db: Kysely<Database>, ator: Ator, mes: string) {
  exigirVer(ator);
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return despesasEntre(db, `${mes}-01`, mesSeguinte(a, m, 1, 1));
}

/**
 * REL-003: despesas entre duas datas (AAAA-MM-DD, fim exclusivo): contas pelo vencimento, pagas ou
 * não; despesas lançadas direto no caixa, remuneração dos entregadores e taxa da operadora pela data.
 */
export async function despesasEntre(db: Kysely<Database>, inicio: string, fim: string) {
  const cats = await parametro<Array<{ nome: string; tipo: 'fixa' | 'variavel' }>>(db, 'categorias_financeiro', []);
  const contas = await carregarContasPagar(db, null, '9999-12-31', { vencimento: { de: inicio, ate: fim } });
  const porCategoria = new Map<string, number>();
  for (const c of contas) porCategoria.set(c.categoria, (porCategoria.get(c.categoria) ?? 0) + c.valor);
  const tipoDe = (nome: string) => cats.find((c) => c.nome === nome)?.tipo ?? 'variavel';
  // Pagamento de conta pelo caixa já está na conta; aqui só as despesas lançadas direto no caixa.
  const caixa = await db
    .selectFrom('movimento_caixa as m')
    .select(['m.descricao', 'm.valor_centavos'])
    .where('m.tipo', '=', 'despesa')
    .where('m.ocorrido_em', '>=', sql<Date>`${inicio}::date`)
    .where('m.ocorrido_em', '<', sql<Date>`${fim}::date`)
    .where((eb) => eb.not(eb.exists(eb.selectFrom('conta_pagar_pagamento as p').select('p.id').whereRef('p.movimento_caixa_id', '=', 'm.id'))))
    .where((eb) => eb.not(eb.exists(eb.selectFrom('movimento_caixa as r').select('r.id').whereRef('r.reverte_id', '=', 'm.id'))))
    .execute();
  const frequencia = new Map<string, number>();
  for (const x of caixa) frequencia.set(x.descricao, (frequencia.get(x.descricao) ?? 0) + 1);
  const [maisFrequente, vezes] = [...frequencia.entries()].sort((x, y) => y[1] - x[1])[0] ?? ['', 0];
  const remuneracao = Number(
    (
      await db
        .selectFrom('remuneracao_lancamento')
        .select((eb) => eb.fn.sum<number>('valor_centavos').as('v'))
        .where('tipo', '=', 'pagamento')
        .where('lancado_em', '>=', sql<Date>`${inicio}::date`)
        .where('lancado_em', '<', sql<Date>`${fim}::date`)
        .executeTakeFirst()
    )?.v ?? 0,
  );
  // FIN-066: a diferença da conciliação é despesa de taxa da operadora.
  const taxaOperadora = Number(
    (
      await db
        .selectFrom('conciliacao_maquininha')
        .select((eb) => eb.fn.sum<number>('taxa_centavos').as('v'))
        .where('creditado_em', '>=', inicio)
        .where('creditado_em', '<', fim)
        .executeTakeFirst()
    )?.v ?? 0,
  );
  const categorias = [...porCategoria.entries()].map(([nome, valor]) => ({ nome, tipo: tipoDe(nome), valor }));
  if (taxaOperadora) categorias.push({ nome: 'Taxa da operadora', tipo: 'variavel', valor: taxaOperadora });
  const caixaTotal = -caixa.reduce((t, x) => t + x.valor_centavos, 0);
  if (caixaTotal) categorias.push({ nome: 'Pequenas despesas do caixa', tipo: 'variavel', valor: caixaTotal });
  if (remuneracao) categorias.push({ nome: 'Remuneração de entregadores', tipo: 'variavel', valor: remuneracao });
  categorias.sort((x, y) => y.valor - x.valor);
  const total = categorias.reduce((t, c) => t + c.valor, 0);
  return {
    total,
    fixas: categorias.filter((c) => c.tipo === 'fixa').reduce((t, c) => t + c.valor, 0),
    variaveis: categorias.filter((c) => c.tipo === 'variavel').reduce((t, c) => t + c.valor, 0),
    naoPagas: contas.reduce((t, c) => t + c.restante, 0),
    pago: contas.reduce((t, c) => t + c.pago, 0),
    caixa: { saidas: caixa.length, total: caixaTotal, maisFrequente, vezes },
    categorias,
  };
}

// ── Contas a receber e fiado (FIN-004 a FIN-006) ───────────────────────────

export interface ContaReceber {
  id: string;
  cliente: string;
  telefone: string | null;
  descricao: string;
  valor: number;
  recebido: number;
  restante: number;
  vencimento: string | null;
  vencida: boolean;
  autorizadoPor: string;
  criadaEm: Date;
}

export async function listarContasReceber(db: Kysely<Database>, ator: Ator, instante = new Date()): Promise<ContaReceber[]> {
  exigirVer(ator);
  const hoje = horaLocal(instante).data;
  const linhas = await db
    .selectFrom('conta_receber as c')
    .innerJoin('pessoa', 'pessoa.id', 'c.autorizado_por')
    .leftJoin('conta_receber_recebimento as r', 'r.conta_receber_id', 'c.id')
    .select(['c.id', 'c.cliente_nome', 'c.cliente_telefone', 'c.descricao', 'c.valor_centavos', 'c.vencimento', 'c.criada_em', 'pessoa.nome as autorizado', sql<number>`coalesce(sum(r.valor_centavos), 0)::int`.as('recebido')])
    .groupBy(['c.id', 'pessoa.nome'])
    .orderBy('c.criada_em')
    .execute();
  return linhas
    .map((l) => ({
      id: l.id,
      cliente: l.cliente_nome,
      telefone: l.cliente_telefone,
      descricao: l.descricao,
      valor: l.valor_centavos,
      recebido: l.recebido,
      restante: l.valor_centavos - l.recebido,
      vencimento: l.vencimento,
      vencida: !!l.vencimento && l.vencimento < hoje && l.recebido < l.valor_centavos,
      autorizadoPor: l.autorizado,
      criadaEm: l.criada_em,
    }))
    .filter((c) => c.restante > 0);
}

export const receberContaSchema = z.object({ chave, valor: z.number().int().positive(), meio: z.enum(['dinheiro', 'pix']) });

/**
 * FIN-006: baixa parcial ou total de um recebível; sem juros nem multa automáticos. Dinheiro entra
 * no caixa aberto; Pix cai na conta que recebe Pix.
 */
export async function receberContaReceber(db: Db, ator: Ator, contaReceberId: string, entrada: z.input<typeof receberContaSchema>, instante = new Date()): Promise<void> {
  const d = receberContaSchema.parse(entrada);
  if (!(pode(ator, 'fin_ver') || (d.meio === 'dinheiro' && pode(ator, 'cx_proprio')))) throw semPermissao('Você não tem permissão para receber contas');
  await db.transaction().execute(async (trx) => {
    const c = await trx.selectFrom('conta_receber').selectAll().where('id', '=', contaReceberId).forUpdate().executeTakeFirst();
    if (!c) throw naoEncontrado('Conta a receber');
    if (await trx.selectFrom('conta_receber_recebimento').select('id').where('chave', '=', d.chave).executeTakeFirst()) return;
    const { v } = (await trx.selectFrom('conta_receber_recebimento').select((eb) => eb.fn.sum<number>('valor_centavos').as('v')).where('conta_receber_id', '=', c.id).executeTakeFirst()) ?? { v: 0 };
    const restante = c.valor_centavos - Number(v ?? 0);
    if (d.valor > restante) throw new ErroDeRegra('maior_que_restante', `Falta receber ${reais(restante)}`, 409);
    let movimentoId: string | null = null;
    let contaId: string | null = null;
    if (d.meio === 'dinheiro') {
      const turno = await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
      if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para receber em dinheiro', 409);
      movimentoId = (
        await trx
          .insertInto('movimento_caixa')
          .values({ turno_id: turno.id, tipo: 'recebimento_fiado', valor_centavos: d.valor, descricao: `Fiado recebido, ${c.cliente_nome}`, autor_id: ator.id, ocorrido_em: instante })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    } else {
      const pix = await trx.selectFrom('conta_financeira').select('id').where('recebe_pix', '=', true).executeTakeFirst();
      if (!pix) throw new ErroDeRegra('sem_conta_pix', 'Cadastre a conta que recebe o Pix em Financeiro, Contas bancárias', 409);
      contaId = pix.id;
    }
    const { id } = await trx
      .insertInto('conta_receber_recebimento')
      .values({ chave: d.chave, conta_receber_id: c.id, valor_centavos: d.valor, meio: d.meio, conta_id: contaId, movimento_caixa_id: movimentoId, autor_id: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta_receber.receber', entidade: 'conta_receber_recebimento', entidade_id: id, depois: { conta: c.id, ...d } });
  });
}

export async function categoriasFinanceiro(db: Kysely<Database>) {
  return parametro<Array<{ nome: string; tipo: 'fixa' | 'variavel' }>>(db, 'categorias_financeiro', []);
}
