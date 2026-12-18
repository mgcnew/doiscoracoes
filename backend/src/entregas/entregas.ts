import { disponiveisParaEntrega } from '../acesso/escala.ts';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import { urlDaFoto } from '../arquivos/fotos.ts';
import { pode, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, existe, naoEncontrado, semPermissao } from '../erros.ts';
import { buscarConta, receberPagamentoEm } from '../pagamentos/pagamentos.ts';
import { avisarPedidos } from '../pedidos/avisos.ts';
import { buscarPedido, listarPedidos, mudarEtapaEm, type PedidoDetalhe } from '../pedidos/pedidos.ts';
import { lancarDiaria, pendenciasDoEntregador, periodoParaDespacho, podeAcertar, type Pendencia } from './pendencias.ts';

const texto = z.string().trim().min(1);
const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');

export interface EntregaResumo {
  id: string;
  numero: number;
  etapa: PedidoDetalhe['etapa'];
  cliente: string | null;
  telefone: string | null;
  endereco: string | null;
  total: number;
  pago: number;
  taxaEntrega: number;
  /** C-Q04: o que o entregador recebe pela entrega. */
  remuneracao: number;
  /** PED-004: como o cliente combinou pagar, com o troco; o entregador vê no cartão. */
  pagamentoCombinado: string | null;
  saiuEm: Date | null;
  encerradoEm: Date | null;
}

export interface Remuneracao {
  /** Entregas concluídas no período, pela taxa calculada (C-Q04, FIN-040). */
  entregas: number;
  ajustes: Array<{ diaria?: boolean; id: string; valor: number; motivo: string; autor: string; em: Date }>;
  devida: number;
  paga: number;
  aPagar: number;
  pagamentos: Array<{ id: string; valor: number; meio: 'dinheiro' | 'pix'; autor: string; em: Date }>;
}

export interface Periodo {
  id: string;
  iniciadoEm: Date;
  iniciadoPor: string;
  pendenciasAnteriores: number;
  cienciaPor: string | null;
  encerradoEm: Date | null;
  encerradoPor: string | null;
  justificativa: string | null;
  entregas: EntregaResumo[];
  remuneracao: Remuneracao;
  /** Pendências que nasceram neste período e ainda não foram repassadas. */
  pendente: number;
  /** FIN-046: o que o entregador repassou das entregas deste período. */
  repasses: Array<{ id: string; valor: number; meio: 'dinheiro' | 'maquininha' | 'conta'; autor: string; em: Date }>;
  /** FIN-049: fundo de troco entregue e devolvido neste período. */
  fundo: Array<{ id: string; tipo: 'entrega' | 'devolucao'; valor: number; autor: string; em: Date }>;
}

export interface Entregador {
  disponivelParaDespacho?: boolean;
  id: string;
  nome: string;
  /** FOT-001: endereço da foto, ou null. */
  foto: string | null;
  periodo: Periodo | null;
  naRua: EntregaResumo[];
  pendencias: Pendencia[];
  /** Pendências de períodos já encerrados (FIN-057). */
  pendenteAnterior: number;
  pendenteTotal: number;
  /** FIN-049: fundo de troco que está com ele (entregue menos devolvido). */
  fundo: number;
}

const resumo = (p: PedidoDetalhe): EntregaResumo => ({
  id: p.id,
  numero: p.numero,
  etapa: p.etapa,
  cliente: p.clienteNome,
  telefone: p.clienteTelefone,
  endereco: p.endereco,
  total: p.total,
  pago: p.pago,
  taxaEntrega: p.taxaEntrega,
  remuneracao: p.taxaCalculada,
  pagamentoCombinado: p.pagamentoIntencao,
  saiuEm: p.saiuEm,
  encerradoEm: p.encerradoEm,
});

async function carregarPeriodo(db: Kysely<Database>, id: string, pendencias?: Pendencia[]): Promise<Periodo> {
  const p = await db
    .selectFrom('periodo_entregador as pe')
    .innerJoin('pessoa as ini', 'ini.id', 'pe.iniciado_por')
    .leftJoin('pessoa as cie', 'cie.id', 'pe.ciencia_por')
    .leftJoin('pessoa as enc', 'enc.id', 'pe.encerrado_por')
    .selectAll('pe')
    .select(['ini.nome as iniciado_por_nome', 'cie.nome as ciencia_por_nome', 'enc.nome as encerrado_por_nome'])
    .where('pe.id', '=', id)
    .executeTakeFirst();
  if (!p) throw naoEncontrado('Período');
  const ids = await db.selectFrom('pedido').select('id').where('periodo_entregador_id', '=', id).execute();
  const entregas = (await listarPedidos(db, ids.map((x) => x.id))).map(resumo);
  const lancs = await db
    .selectFrom('remuneracao_lancamento as r')
    .innerJoin('pessoa', 'pessoa.id', 'r.autor_id')
    .selectAll('r')
    .select('pessoa.nome as autor')
    .where('periodo_id', '=', id)
    .orderBy('lancado_em')
    .execute();
  const porEntregas = entregas.filter((e) => e.etapa === 'concluido').reduce((t, e) => t + e.remuneracao, 0);
  const ajustes = lancs.filter((l) => l.tipo === 'ajuste').map((l) => ({ id: l.id, diaria: l.chave?.startsWith('diaria:'), valor: l.valor_centavos, motivo: l.motivo ?? '', autor: l.autor, em: l.lancado_em }));
  const pagamentos = lancs.filter((l) => l.tipo === 'pagamento').map((l) => ({ id: l.id, valor: l.valor_centavos, meio: existe(l.meio, 'Meio do pagamento'), autor: l.autor, em: l.lancado_em }));
  const devida = porEntregas + ajustes.reduce((t, a) => t + a.valor, 0);
  const paga = pagamentos.reduce((t, a) => t + a.valor, 0);
  const pend = pendencias ?? (await pendenciasDoEntregador(db, p.entregador_id));
  const [repasses, fundo] = await Promise.all([
    db
      .selectFrom('repasse_item as ri')
      .innerJoin('repasse_entregador as r', 'r.id', 'ri.repasse_id')
      .innerJoin('pagamento as pg', 'pg.id', 'ri.pagamento_id')
      .innerJoin('pedido as pe', 'pe.id', 'pg.pedido_id')
      .innerJoin('pessoa', 'pessoa.id', 'r.autor_id')
      .select(['r.id', 'r.meio', 'r.ocorrido_em', 'pessoa.nome as autor', sql<number>`sum(ri.valor_centavos)::int`.as('valor')])
      .where('pe.periodo_entregador_id', '=', id)
      .groupBy(['r.id', 'pessoa.nome'])
      .orderBy('r.ocorrido_em')
      .execute(),
    db
      .selectFrom('fundo_entregador as f')
      .innerJoin('pessoa', 'pessoa.id', 'f.autor_id')
      .select(['f.id', 'f.tipo', 'f.valor_centavos', 'f.ocorrido_em', 'pessoa.nome as autor'])
      .where('f.periodo_id', '=', id)
      .orderBy('f.ocorrido_em')
      .execute(),
  ]);
  return {
    id: p.id,
    iniciadoEm: p.iniciado_em,
    iniciadoPor: p.iniciado_por_nome,
    pendenciasAnteriores: p.pendencias_anteriores_centavos,
    cienciaPor: p.ciencia_por_nome,
    encerradoEm: p.encerrado_em,
    encerradoPor: p.encerrado_por_nome,
    justificativa: p.justificativa_encerramento,
    entregas,
    remuneracao: { entregas: porEntregas, ajustes, devida, paga, aPagar: Math.max(0, devida - paga), pagamentos },
    pendente: pend.filter((x) => x.periodoId === id).reduce((t, x) => t + x.pendente, 0),
    repasses: repasses.map((r) => ({ id: r.id, valor: r.valor, meio: r.meio, autor: r.autor, em: r.ocorrido_em })),
    fundo: fundo.map((f) => ({ id: f.id, tipo: f.tipo, valor: f.valor_centavos, autor: f.autor, em: f.ocorrido_em })),
  };
}

/** FIN-049: o fundo de troco com o entregador, de todos os períodos. */
async function fundoComEntregador(db: Kysely<Database>, entregadorId: string): Promise<number> {
  const r = await db
    .selectFrom('fundo_entregador')
    .select(sql<number>`coalesce(sum(case when tipo = 'entrega' then valor_centavos else -valor_centavos end), 0)::int`.as('saldo'))
    .where('entregador_id', '=', entregadorId)
    .executeTakeFirstOrThrow();
  return r.saldo;
}

async function carregarEntregador(db: Kysely<Database>, pessoa: { id: string; nome: string; foto: string | null }): Promise<Entregador> {
  const pendencias = await pendenciasDoEntregador(db, pessoa.id);
  const aberto = await db.selectFrom('periodo_entregador').select('id').where('entregador_id', '=', pessoa.id).where('encerrado_em', 'is', null).executeTakeFirst();
  const periodo = aberto ? await carregarPeriodo(db, aberto.id, pendencias) : null;
  const pendenteTotal = pendencias.reduce((t, p) => t + p.pendente, 0);
  const fundo = await fundoComEntregador(db, pessoa.id);
  return {
    id: pessoa.id,
    nome: pessoa.nome,
    foto: urlDaFoto(pessoa.foto),
    periodo,
    naRua: periodo ? periodo.entregas.filter((e) => e.etapa === 'entrega') : [],
    pendencias,
    pendenteAnterior: pendenteTotal - (periodo?.pendente ?? 0),
    pendenteTotal,
    fundo,
  };
}

const podeVerEntregas = (ator: Ator) => pode(ator, 'en_dev') || pode(ator, 'en_acerto') || pode(ator, 'ped_criar');

/** Tela de Entregas: prontos para sair e a situação de cada entregador ativo. */
export async function situacaoDasEntregas(db: Kysely<Database>, ator: Ator) {
  if (!podeVerEntregas(ator)) throw semPermissao();
  const pessoas = await db.selectFrom('pessoa').select(['id', 'nome', 'foto']).where(eb => eb.or([eb('perfil', '=', 'entregador'), eb('escala', 'is not', null)])).where('ativo', '=', true).orderBy('nome').execute();
  const disponiveis = new Set((await disponiveisParaEntrega(db)).map(p => p.id));
  const prontos = await db.selectFrom('pedido').select('id').where('canal', '=', 'delivery').where('etapa', '=', 'pronto').orderBy('numero').execute();
  return {
    prontos: (await listarPedidos(db, prontos.map((p) => p.id))).map(resumo),
    entregadores: await Promise.all(pessoas.map(async (p): Promise<Entregador> => ({
      ...await carregarEntregador(db, p),
      disponivelParaDespacho: disponiveis.has(p.id),
    }))),
  };
}

/** FIN-046: o entregador vê só o próprio período, pendências e acertos anteriores. */
export async function minhasEntregas(db: Kysely<Database>, ator: Ator) {
  const p = await db.selectFrom('pessoa').select(['id', 'nome', 'perfil', 'foto']).where('id', '=', ator.id).executeTakeFirstOrThrow();
  if (ator.perfil !== 'entregador' && !ator.entregaSimultanea) throw semPermissao('Só entregadores têm esta tela');
  const anteriores = await db
    .selectFrom('periodo_entregador')
    .select('id')
    .where('entregador_id', '=', ator.id)
    .where('encerrado_em', 'is not', null)
    .orderBy('encerrado_em', 'desc')
    .limit(10)
    .execute();
  return { ...(await carregarEntregador(db, p)), anteriores: await Promise.all(anteriores.map((a) => carregarPeriodo(db, a.id))) };
}

async function exigirEntregador(db: Kysely<Database>, id: string) {
  const e = await db.selectFrom('pessoa').select(['id', 'nome', 'foto']).where('id', '=', id).where(eb => eb.or([eb('perfil', '=', 'entregador'), eb('escala', 'is not', null)])).executeTakeFirst();
  if (!e) throw naoEncontrado('Entregador');
  return e;
}

// ── Período ────────────────────────────────────────────────────────────────

/**
 * FIN-057: iniciar o período com pendências anteriores exige a ciência de quem faz o acerto. As
 * pendências continuam ligadas aos períodos de origem, sem compensação nem transferência.
 */
export async function iniciarPeriodo(db: Db, ator: Ator, entregadorId: string, ciente = false): Promise<Entregador> {
  if (!podeAcertar(ator)) throw semPermissao('Você não tem permissão para fazer acerto com entregadores');
  const e = await exigirEntregador(db, entregadorId);
  await db.transaction().execute(async (trx) => {
    if (await trx.selectFrom('periodo_entregador').select('id').where('entregador_id', '=', e.id).where('encerrado_em', 'is', null).executeTakeFirst()) {
      throw new ErroDeRegra('periodo_aberto', `${e.nome} já está com um período aberto`, 409);
    }
    const anteriores = (await pendenciasDoEntregador(trx, e.id)).reduce((t, p) => t + p.pendente, 0);
    if (anteriores > 0 && !ciente) {
      throw new ErroDeRegra('ciencia_obrigatoria', `${e.nome} tem ${reais(anteriores)} pendentes de períodos anteriores: confirme que está ciente`, 409);
    }
    const { id } = await trx
      .insertInto('periodo_entregador')
      .values({ entregador_id: e.id, iniciado_por: ator.id, pendencias_anteriores_centavos: anteriores, ciencia_por: anteriores > 0 ? ator.id : null })
      .returning('id')
      .executeTakeFirstOrThrow();
    await lancarDiaria(trx, ator, e.id, id);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'entregador.iniciar_periodo', entidade: 'periodo_entregador', entidade_id: id, depois: { entregador: e.id, pendenciasAnteriores: anteriores } });
  });
  return carregarEntregador(db, e);
}

/**
 * Encerrar o período (FIN-043, FIN-044, C-Q16.3): não é quitação. Sem entrega na rua; com
 * pendência do período, a justificativa é obrigatória e a pendência continua.
 */
export async function encerrarPeriodo(db: Db, ator: Ator, periodoId: string, justificativa?: string | null, instante = new Date()): Promise<Periodo> {
  if (!podeAcertar(ator)) throw semPermissao('Você não tem permissão para fazer acerto com entregadores');
  const just = justificativa?.trim() || null;
  await db.transaction().execute(async (trx) => {
    const p = await trx.selectFrom('periodo_entregador').selectAll().where('id', '=', periodoId).forUpdate().executeTakeFirst();
    if (!p) throw naoEncontrado('Período');
    if (p.encerrado_em) throw new ErroDeRegra('periodo_encerrado', 'Este período já foi encerrado', 409);
    const periodo = await carregarPeriodo(trx, periodoId);
    if (periodo.entregas.some((e) => e.etapa === 'entrega')) throw new ErroDeRegra('entrega_na_rua', 'Ainda há entrega na rua neste período', 409);
    // FIN-049: o fundo de troco que não voltou fica com o entregador, como pendência dele.
    const fundo = await fundoComEntregador(trx, p.entregador_id);
    const fica = [periodo.pendente > 0 && `${reais(periodo.pendente)} pendentes`, fundo > 0 && `${reais(fundo)} de fundo de troco com ele`].filter(Boolean).join(' e ');
    if (fica && !just) throw new ErroDeRegra('justificativa_obrigatoria', `Ficam ${fica}: explique antes de encerrar`);
    await trx.updateTable('periodo_entregador').set({ encerrado_por: ator.id, encerrado_em: instante, justificativa_encerramento: just }).where('id', '=', periodoId).execute();
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'entregador.encerrar_periodo',
      entidade: 'periodo_entregador',
      entidade_id: periodoId,
      motivo: just,
      depois: { pendente: periodo.pendente, fundo, remuneracaoDevida: periodo.remuneracao.devida, remuneracaoPaga: periodo.remuneracao.paga },
    });
  });
  return carregarPeriodo(db, periodoId);
}

// ── Entrega ────────────────────────────────────────────────────────────────

const parteEntrega = z.object({
  chave: z.string().trim().min(8),
  meio: z.enum(['dinheiro', 'pix', 'credito', 'debito', 'vale']),
  destinoPix: z.enum(['maquininha', 'entregador']).optional(),
  bandeira: z.string().trim().min(1).max(40).optional(),
});
export const concluirSchema = z.object({
  pagamento: z.union([parteEntrega, z.array(parteEntrega.extend({ valor: z.number().int().positive() })).min(1)]).nullish(),
});

/**
 * "Entreguei e recebi" (FIN-048): registra o que faltava, com o entregador (dinheiro ou Pix na conta
 * dele) ou na maquininha que levou, e conclui a entrega. A sobra que o cliente deixou com ele fica
 * fora do sistema (FIN-065).
 */
export async function concluirEntrega(db: Db, ator: Ator, pedidoId: string, entrada: z.input<typeof concluirSchema>, instante = new Date()): Promise<PedidoDetalhe> {
  const d = concluirSchema.parse(entrada);
  await db.transaction().execute(async trx => {
    const p = await trx.selectFrom('pedido').select(['etapa', 'numero']).where('id', '=', pedidoId).forUpdate().executeTakeFirst();
    if (!p) throw naoEncontrado('Pedido');
    if (p.etapa !== 'entrega') throw new ErroDeRegra('etapa_invalida', 'O pedido #' + p.numero + ' não está na rua', 409);
    const ref = { tipo: 'pedido', id: pedidoId } as const;
    const { falta } = await buscarConta(trx, ref);
    if (falta > 0 && !d.pagamento) throw new ErroDeRegra('pagamento_obrigatorio', 'Faltam ' + reais(falta) + ': diga como o cliente pagou');
    // Clientes antigos enviam um único meio sem valor.
    const partes = Array.isArray(d.pagamento) ? d.pagamento : d.pagamento && falta > 0 ? [{ ...d.pagamento, valor: falta }] : [];
    if (partes.reduce((s, parte) => s + parte.valor, 0) !== falta) {
      throw new ErroDeRegra('total_invalido', 'Os pagamentos precisam somar ' + reais(falta));
    }
    for (const { destinoPix, ...parte } of partes) {
      const destino = parte.meio === 'pix' ? (destinoPix ?? 'maquininha')
        : parte.meio === 'dinheiro' ? 'entregador' : 'maquininha';
      await receberPagamentoEm(trx, ator, ref, { ...parte, destino }, instante);
    }
    if ((await buscarConta(trx, ref)).falta > 0) throw new ErroDeRegra('pagamento_incompleto', 'Confira os pagamentos da entrega');
    await mudarEtapaEm(trx, ator, pedidoId, 'concluido', {}, instante);
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

// ── Entrega que não deu certo (ENT-003) ────────────────────────────────────

/** A viagem perdida vira ajuste na remuneração do entregador que fez a tentativa (FIN-042). */
async function pagarViagem(trx: Kysely<Database>, ator: Ator, periodoId: string | null, pedidoId: string, valor: number, motivo: string) {
  if (!periodoId || valor <= 0) return;
  await trx.insertInto('remuneracao_lancamento').values({ periodo_id: periodoId, tipo: 'ajuste', valor_centavos: valor, motivo, pedido_id: pedidoId, autor_id: ator.id }).execute();
}

async function naRua(trx: Kysely<Database>, pedidoId: string) {
  const p = await trx
    .selectFrom('pedido')
    .leftJoin('pessoa', 'pessoa.id', 'pedido.entregador_id')
    .select(['pedido.id', 'pedido.numero', 'pedido.etapa', 'pedido.canal', 'pedido.entregador_id', 'pedido.periodo_entregador_id', 'pessoa.nome as entregador'])
    .where('pedido.id', '=', pedidoId)
    .forUpdate('pedido')
    .executeTakeFirst();
  if (!p) throw naoEncontrado('Pedido');
  if (p.canal !== 'delivery' || p.etapa !== 'entrega') throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} não está na rua`, 409);
  return p;
}

export const voltouSchema = z.object({
  /** Cliente não encontrado, recusou, endereço errado… */
  motivo: texto,
  /** O que o entregador recebe pela viagem perdida (0 a nada), em centavos. */
  pagarAoEntregador: z.number().int().min(0),
});

/**
 * ENT-003 (FIN-041, FIN-042): o pedido voltou sem ser entregue. Volta para Pronto, sem entregador,
 * à espera de nova saída, retirada ou cancelamento; nada é cancelado sozinho. Quem registra decide
 * quanto o entregador recebe pela viagem, que entra como ajuste no acerto dele.
 */
export async function voltouSemEntregar(db: Db, ator: Ator, pedidoId: string, entrada: z.input<typeof voltouSchema>, instante = new Date()): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_criar')) throw semPermissao();
  const d = voltouSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const p = await naRua(trx, pedidoId);
    await mudarEtapaEm(trx, ator, pedidoId, 'pronto', { motivo: `${d.motivo}${p.entregador ? ` (${p.entregador})` : ''}` }, instante);
    await pagarViagem(trx, ator, p.periodo_entregador_id, pedidoId, d.pagarAoEntregador, `Entrega frustrada, pedido #${p.numero}: ${d.motivo}`);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'entrega.voltou', entidade: 'pedido', entidade_id: pedidoId, motivo: d.motivo, depois: { entregador: p.entregador_id, pagarAoEntregador: d.pagarAoEntregador } });
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

export const trocarEntregadorSchema = z.object({
  entregadorId: z.uuid(),
  /** Moto quebrou, acidente… */
  motivo: texto,
  /** O que o primeiro entregador recebe pela viagem (0 a nada), em centavos; a taxa fica com quem entregar. */
  pagarAoAnterior: z.number().int().min(0),
});

/**
 * ENT-003: outro entregador assume a entrega na rua (moto quebrou). O pedido continua Em entrega; a
 * remuneração da entrega fica com quem concluir, e o primeiro recebe o que for decidido aqui.
 */
export async function trocarEntregador(db: Db, ator: Ator, pedidoId: string, entrada: z.input<typeof trocarEntregadorSchema>): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_criar')) throw semPermissao();
  const d = trocarEntregadorSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const p = await naRua(trx, pedidoId);
    if (p.entregador_id === d.entregadorId) throw new ErroDeRegra('mesmo_entregador', 'Escolha outro entregador', 409);
    const novo = (await disponiveisParaEntrega(trx)).find(p => p.id === d.entregadorId);
    if (!novo) throw new ErroDeRegra('entregador_invalido', 'Entregador não encontrado ou desativado');
    const periodo = await periodoParaDespacho(trx, ator, novo.id);
    await trx.updateTable('pedido').set({ entregador_id: novo.id, periodo_entregador_id: periodo }).where('id', '=', pedidoId).execute();
    await trx.insertInto('pedido_evento').values({ pedido_id: pedidoId, autor_id: ator.id, evento: `Entrega passou de ${p.entregador ?? 'sem entregador'} para ${novo.nome}: ${d.motivo}` }).execute();
    await pagarViagem(trx, ator, p.periodo_entregador_id, pedidoId, d.pagarAoAnterior, `Entrega passada a ${novo.nome}, pedido #${p.numero}: ${d.motivo}`);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'entrega.trocar_entregador', entidade: 'pedido', entidade_id: pedidoId, motivo: d.motivo, antes: { entregador: p.entregador_id }, depois: { entregador: novo.id, pagarAoAnterior: d.pagarAoAnterior } });
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

// ── Repasse do entregador ao restaurante ───────────────────────────────────

export const repasseSchema = z.object({
  chave: z.string().trim().min(8).max(100),
  valor: z.number().int().positive(),
  meio: z.enum(['dinheiro', 'maquininha', 'conta']),
  referencia: z.string().trim().nullish().transform((v) => v || null),
  /** Pendências que este repasse quita; sem lista, as mais antigas primeiro. */
  pagamentos: z.array(z.uuid()).nullish(),
});

/**
 * FIN-043, FIN-053, FIN-054: o entregador entrega o dinheiro ou repassa o Pix. Reduz as pendências
 * ligadas, mais antigas primeiro; nunca cria venda nem pagamento do pedido. Dinheiro entra no caixa.
 * Sobra em mãos do entregador não entra (FIN-065): repasse acima do pendente é recusado.
 */
export async function receberRepasse(db: Db, ator: Ator, entregadorId: string, entrada: z.input<typeof repasseSchema>, instante = new Date()): Promise<Entregador> {
  if (!pode(ator, 'en_dev')) throw semPermissao('Você não tem permissão para receber dinheiro dos entregadores');
  const d = repasseSchema.parse(entrada);
  const e = await exigirEntregador(db, entregadorId);
  await db.transaction().execute(async (trx) => {
    // Trava o entregador: dois repasses dele entram um de cada vez.
    await trx.selectFrom('pessoa').select('id').where('id', '=', e.id).forUpdate().executeTakeFirst();
    if (await trx.selectFrom('repasse_entregador').select('id').where('chave', '=', d.chave).executeTakeFirst()) return;
    let pendencias = await pendenciasDoEntregador(trx, e.id);
    const escolhidos = d.pagamentos;
    if (escolhidos?.length) pendencias = pendencias.filter((p) => escolhidos.includes(p.pagamentoId));
    const disponivel = pendencias.reduce((t, p) => t + p.pendente, 0);
    if (d.valor > disponivel) {
      throw new ErroDeRegra('repasse_maior', disponivel ? `${e.nome} deve ${reais(disponivel)}; o que passar disso fica com ele` : `${e.nome} não tem pendência`, 409);
    }
    let movimentoId: string | null = null;
    if (d.meio === 'dinheiro') {
      const turno = await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
      if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para receber o dinheiro do entregador', 409);
      const pedidos = [...new Set(pendencias.map((p) => `#${p.pedido}`))].join(', ');
      movimentoId = (
        await trx
          .insertInto('movimento_caixa')
          .values({ turno_id: turno.id, tipo: 'devolucao_entregador', valor_centavos: d.valor, descricao: `${e.nome}, ${pedidos}`, autor_id: ator.id, ocorrido_em: instante })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    }
    const { id } = await trx
      .insertInto('repasse_entregador')
      .values({ chave: d.chave, entregador_id: e.id, valor_centavos: d.valor, meio: d.meio, referencia: d.referencia, autor_id: ator.id, ocorrido_em: instante, movimento_caixa_id: movimentoId })
      .returning('id')
      .executeTakeFirstOrThrow();
    let resta = d.valor;
    const itens: Array<{ repasse_id: string; pagamento_id: string; valor_centavos: number }> = [];
    for (const p of pendencias) {
      if (resta === 0) break;
      const v = Math.min(resta, p.pendente);
      itens.push({ repasse_id: id, pagamento_id: p.pagamentoId, valor_centavos: v });
      resta -= v;
    }
    await trx.insertInto('repasse_item').values(itens).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'entregador.repasse', entidade: 'repasse_entregador', entidade_id: id, depois: { entregador: e.id, valor: d.valor, meio: d.meio, itens } });
  });
  avisarPedidos();
  return carregarEntregador(db, e);
}

// ── Remuneração ────────────────────────────────────────────────────────────

export const pagarRemuneracaoSchema = z.object({ chave: z.string().trim().min(8).max(100), valor: z.number().int().positive(), meio: z.enum(['dinheiro', 'pix']) });

/**
 * FIN-043, FIN-048: pagar a remuneração é operação própria, nunca descontada do dinheiro que o
 * entregador deve. Em dinheiro, sai do caixa como remuneração (despesa operacional, FIN-058).
 */
export async function pagarRemuneracao(db: Db, ator: Ator, periodoId: string, entrada: z.input<typeof pagarRemuneracaoSchema>, instante = new Date()): Promise<Periodo> {
  if (!podeAcertar(ator)) throw semPermissao('Você não tem permissão para fazer acerto com entregadores');
  const d = pagarRemuneracaoSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const p = await trx
      .selectFrom('periodo_entregador')
      .innerJoin('pessoa', 'pessoa.id', 'periodo_entregador.entregador_id')
      .select(['periodo_entregador.id', 'pessoa.nome'])
      .where('periodo_entregador.id', '=', periodoId)
      .forUpdate()
      .executeTakeFirst();
    if (!p) throw naoEncontrado('Período');
    if (await trx.selectFrom('remuneracao_lancamento').select('id').where('chave', '=', d.chave).executeTakeFirst()) return;
    const periodo = await carregarPeriodo(trx, periodoId);
    if (d.valor > periodo.remuneracao.aPagar) throw new ErroDeRegra('maior_que_devido', `A remuneração a pagar é ${reais(periodo.remuneracao.aPagar)}`, 409);
    let movimentoId: string | null = null;
    if (d.meio === 'dinheiro') {
      const turno = await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
      if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para pagar em dinheiro', 409);
      movimentoId = (
        await trx
          .insertInto('movimento_caixa')
          .values({ turno_id: turno.id, tipo: 'remuneracao_entregador', valor_centavos: -d.valor, descricao: `Remuneração de ${p.nome}`, autor_id: ator.id, ocorrido_em: instante })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    }
    const { id } = await trx
      .insertInto('remuneracao_lancamento')
      .values({ chave: d.chave, periodo_id: periodoId, tipo: 'pagamento', valor_centavos: d.valor, meio: d.meio, autor_id: ator.id, movimento_caixa_id: movimentoId })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'entregador.pagar_remuneracao', entidade: 'remuneracao_lancamento', entidade_id: id, depois: { periodo: periodoId, ...d } });
  });
  return carregarPeriodo(db, periodoId);
}

export const ajusteSchema = z.object({ valor: z.number().int().refine((v) => v !== 0, 'Informe o valor'), motivo: texto, pedidoId: z.uuid().nullish() });

/** FIN-042, FIN-045: ajuste da remuneração (entrega frustrada, correção), com motivo; nada é apagado. */
export async function ajustarRemuneracao(db: Db, ator: Ator, periodoId: string, entrada: z.input<typeof ajusteSchema>): Promise<Periodo> {
  if (!podeAcertar(ator)) throw semPermissao('Você não tem permissão para fazer acerto com entregadores');
  const d = ajusteSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const p = await trx.selectFrom('periodo_entregador').select('id').where('id', '=', periodoId).forUpdate().executeTakeFirst();
    if (!p) throw naoEncontrado('Período');
    const periodo = await carregarPeriodo(trx, periodoId);
    if (periodo.remuneracao.devida + d.valor < periodo.remuneracao.paga) throw new ErroDeRegra('ajuste_invalido', 'O ajuste deixaria a remuneração abaixo do que já foi pago');
    const { id } = await trx
      .insertInto('remuneracao_lancamento')
      .values({ periodo_id: periodoId, tipo: 'ajuste', valor_centavos: d.valor, motivo: d.motivo, pedido_id: d.pedidoId ?? null, autor_id: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'entregador.ajustar_remuneracao', entidade: 'remuneracao_lancamento', entidade_id: id, motivo: d.motivo, depois: { periodo: periodoId, valor: d.valor } });
  });
  return carregarPeriodo(db, periodoId);
}

// ── Fundo de troco (FIN-049) ───────────────────────────────────────────────

export const fundoSchema = z.object({ chave: z.string().trim().min(8).max(100), valor: z.number().int().positive() });

/**
 * Decisão de 03/12/2026: o fundo de troco sai da gaveta do caixa aberto, como movimento interno
 * (não é despesa nem remuneração). Fica no período do entregador; sem período, abre um, como no
 * despacho (FIN-057).
 */
export async function entregarFundo(db: Db, ator: Ator, entregadorId: string, entrada: z.input<typeof fundoSchema>, instante = new Date()): Promise<Entregador> {
  if (!podeAcertar(ator)) throw semPermissao('Você não tem permissão para fazer acerto com entregadores');
  const d = fundoSchema.parse(entrada);
  const e = await exigirEntregador(db, entregadorId);
  await db.transaction().execute(async (trx) => {
    await trx.selectFrom('pessoa').select('id').where('id', '=', e.id).forUpdate().executeTakeFirst();
    if (await trx.selectFrom('fundo_entregador').select('id').where('chave', '=', d.chave).executeTakeFirst()) return;
    const turno = await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
    if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para entregar o fundo de troco', 409);
    const periodoId = await periodoParaDespacho(trx, ator, e.id, instante);
    const mov = await trx
      .insertInto('movimento_caixa')
      .values({ turno_id: turno.id, tipo: 'fundo_entregador', valor_centavos: -d.valor, descricao: `Fundo de troco de ${e.nome}`, autor_id: ator.id, ocorrido_em: instante })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id } = await trx
      .insertInto('fundo_entregador')
      .values({ chave: d.chave, entregador_id: e.id, periodo_id: periodoId, tipo: 'entrega', valor_centavos: d.valor, movimento_caixa_id: mov.id, autor_id: ator.id, ocorrido_em: instante })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'entregador.fundo_entregar', entidade: 'fundo_entregador', entidade_id: id, depois: { entregador: e.id, valor: d.valor } });
  });
  avisarPedidos();
  return carregarEntregador(db, e);
}

/** Devolução do fundo, no acerto: volta para a gaveta. Mais do que está com ele é recusado. */
export async function devolverFundo(db: Db, ator: Ator, entregadorId: string, entrada: z.input<typeof fundoSchema>, instante = new Date()): Promise<Entregador> {
  if (!pode(ator, 'en_dev')) throw semPermissao('Você não tem permissão para receber dinheiro dos entregadores');
  const d = fundoSchema.parse(entrada);
  const e = await exigirEntregador(db, entregadorId);
  await db.transaction().execute(async (trx) => {
    await trx.selectFrom('pessoa').select('id').where('id', '=', e.id).forUpdate().executeTakeFirst();
    if (await trx.selectFrom('fundo_entregador').select('id').where('chave', '=', d.chave).executeTakeFirst()) return;
    const comEle = await fundoComEntregador(trx, e.id);
    if (d.valor > comEle) throw new ErroDeRegra('fundo_maior', comEle ? `${e.nome} está com ${reais(comEle)} de fundo de troco` : `${e.nome} não está com fundo de troco`, 409);
    const turno = await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
    if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para receber o fundo de troco', 409);
    const aberto = await trx.selectFrom('periodo_entregador').select('id').where('entregador_id', '=', e.id).where('encerrado_em', 'is', null).executeTakeFirst();
    const mov = await trx
      .insertInto('movimento_caixa')
      .values({ turno_id: turno.id, tipo: 'devolucao_fundo', valor_centavos: d.valor, descricao: `Fundo de troco devolvido por ${e.nome}`, autor_id: ator.id, ocorrido_em: instante })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id } = await trx
      .insertInto('fundo_entregador')
      .values({ chave: d.chave, entregador_id: e.id, periodo_id: aberto?.id ?? null, tipo: 'devolucao', valor_centavos: d.valor, movimento_caixa_id: mov.id, autor_id: ator.id, ocorrido_em: instante })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'entregador.fundo_devolver', entidade: 'fundo_entregador', entidade_id: id, depois: { entregador: e.id, valor: d.valor, ficaComEle: comEle - d.valor } });
  });
  avisarPedidos();
  return carregarEntregador(db, e);
}

// ── Comprovantes (FIN-046) ─────────────────────────────────────────────────

/** Acertos já encerrados do entregador, para consultar e imprimir; o entregador vê os dele em "minhas". */
export async function periodosDoEntregador(db: Kysely<Database>, ator: Ator, entregadorId: string): Promise<Periodo[]> {
  if (!podeAcertar(ator) && !pode(ator, 'en_dev')) throw semPermissao();
  await exigirEntregador(db, entregadorId);
  const ids = await db
    .selectFrom('periodo_entregador')
    .select('id')
    .where('entregador_id', '=', entregadorId)
    .where('encerrado_em', 'is not', null)
    .orderBy('encerrado_em', 'desc')
    .limit(20)
    .execute();
  return Promise.all(ids.map((p) => carregarPeriodo(db, p.id)));
}
