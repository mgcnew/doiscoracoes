import { z } from 'zod';
import type { Kysely } from 'kysely';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database, TipoMovimentoCaixa } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';
import { parametro } from '../pedidos/pedidos.ts';

const texto = z.string().trim().min(1);
const centavos = z.number().int().positive();

export interface Movimento {
  id: string;
  tipo: TipoMovimentoCaixa;
  valor: number;
  descricao: string;
  categoria: string | null;
  destino: string | null;
  autor: string;
  ocorridoEm: Date;
  lancadoDepois: boolean;
  /** Já corrigido por uma reversão. */
  revertido: boolean;
  reverteId: string | null;
}

export interface Turno {
  id: string;
  periodo: 'dia' | 'noite';
  abertoPor: { id: string; nome: string };
  abertoEm: Date;
  fundoContado: number;
  fundoEsperado: number | null;
  justificativaAbertura: string | null;
  /** Fundo + entradas − saídas: o que deve haver na gaveta agora. Null na contagem às cegas (CX-001). */
  esperado: number | null;
  /** CX-001: o turno está às cegas para quem pediu (vendas e esperado escondidos). */
  asCegas: boolean;
  /** CX-001: contagens feitas no fechamento (no máximo 2) e a primeira, guardada para os proprietários. */
  contagens: number;
  primeiraContagem: number | null;
  ultimaContagem: number | null;
  movimentos: Movimento[];
  fechadoEm: Date | null;
  fechadoPor: string | null;
  encontrado: number | null;
  diferenca: number | null;
  motivoDiferenca: 'sei' | 'nao' | null;
  justificativaFechamento: string | null;
  reconhecidoEm: Date | null;
}

/** CX-001: o que quem opera o caixa lança; as vendas e os recebimentos automáticos ficam escondidos às cegas. */
const LANCADOS_A_MAO: TipoMovimentoCaixa[] = ['suprimento', 'sangria', 'despesa'];

/** CX-001: os proprietários veem tudo; os demais contam às cegas. */
export const contaAsCegas = (ator: Ator | null | undefined) => !!ator && !temAcessoTotal(ator.perfil);

async function carregarTurno(db: Kysely<Database>, id: string, asCegasPara: boolean = false): Promise<Turno> {
  const t = await db
    .selectFrom('turno_caixa')
    .innerJoin('pessoa as abriu', 'abriu.id', 'turno_caixa.aberto_por')
    .leftJoin('pessoa as fechou', 'fechou.id', 'turno_caixa.fechado_por')
    .selectAll('turno_caixa')
    .select(['abriu.nome as aberto_por_nome', 'fechou.nome as fechado_por_nome'])
    .where('turno_caixa.id', '=', id)
    .executeTakeFirst();
  if (!t) throw naoEncontrado('Turno');
  const movs = await db
    .selectFrom('movimento_caixa')
    .innerJoin('pessoa', 'pessoa.id', 'movimento_caixa.autor_id')
    .selectAll('movimento_caixa')
    .select('pessoa.nome as autor')
    .where('turno_id', '=', id)
    .orderBy('ocorrido_em')
    .orderBy('lancado_em')
    .execute();
  const revertidos = new Set(movs.map((m) => m.reverte_id).filter(Boolean));
  const movimentos = movs.map((m) => ({
    id: m.id,
    tipo: m.tipo,
    valor: m.valor_centavos,
    descricao: m.descricao,
    categoria: m.categoria,
    destino: m.destino,
    autor: m.autor,
    ocorridoEm: m.ocorrido_em,
    lancadoDepois: m.lancado_depois,
    revertido: revertidos.has(m.id),
    reverteId: m.reverte_id,
  }));
  const esperado = t.fundo_contado_centavos + movimentos.reduce((s, m) => s + m.valor, 0);
  // Às cegas: turno aberto e ainda sem contagem conferida.
  const cego = asCegasPara && !t.fechado_em && t.contagens === 0;
  const visiveis = cego
    ? movimentos.filter((m) => LANCADOS_A_MAO.includes(m.tipo) || (m.tipo === 'reversao' && movimentos.some((x) => x.id === m.reverteId && LANCADOS_A_MAO.includes(x.tipo))))
    : movimentos;
  return {
    id: t.id,
    periodo: t.periodo,
    abertoPor: { id: t.aberto_por, nome: t.aberto_por_nome },
    abertoEm: t.aberto_em,
    fundoContado: t.fundo_contado_centavos,
    fundoEsperado: cego ? null : t.fundo_esperado_centavos,
    justificativaAbertura: t.justificativa_abertura,
    esperado: cego ? null : (t.esperado_centavos ?? esperado),
    asCegas: cego,
    contagens: t.contagens,
    primeiraContagem: t.primeira_contagem_centavos,
    ultimaContagem: t.ultima_contagem_centavos,
    movimentos: visiveis,
    fechadoEm: t.fechado_em,
    fechadoPor: t.fechado_por_nome,
    encontrado: t.encontrado_centavos,
    diferenca: t.encontrado_centavos === null ? null : t.encontrado_centavos - (t.esperado_centavos ?? esperado),
    motivoDiferenca: t.motivo_diferenca,
    justificativaFechamento: t.justificativa_fechamento,
    reconhecidoEm: t.reconhecido_em,
  };
}

/**
 * Turno aberto, se houver, e o dinheiro que o último fechamento deixou na gaveta (FIN-009). Para quem
 * conta às cegas (CX-001), sem o esperado do turno nem o que ficou na gaveta.
 */
export async function situacaoDoCaixa(db: Kysely<Database>, ator?: Ator): Promise<{ aberto: Turno | null; ultimoFechado: Turno | null; deixadoNaGaveta: number | null }> {
  const cego = contaAsCegas(ator);
  const aberto = await db.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).executeTakeFirst();
  const ultimo = await db.selectFrom('turno_caixa').select('id').where('fechado_em', 'is not', null).orderBy('fechado_em', 'desc').limit(1).executeTakeFirst();
  const ultimoFechado = ultimo ? await carregarTurno(db, ultimo.id) : null;
  return {
    aberto: aberto ? await carregarTurno(db, aberto.id, cego) : null,
    ultimoFechado,
    deixadoNaGaveta: cego && !aberto ? null : (ultimoFechado?.encontrado ?? null),
  };
}

/** Só quem abriu mexe no próprio turno; quem tem acesso total pode em qualquer um. */
function exigirDono(ator: Ator, turno: { aberto_por: string }): void {
  if (!pode(ator, 'cx_proprio')) throw semPermissao('Você não tem permissão para operar o caixa');
  if (turno.aberto_por !== ator.id && !temAcessoTotal(ator.perfil)) throw semPermissao('Este turno foi aberto por outra pessoa');
}

async function turnoAbertoTravado(trx: Kysely<Database>) {
  const t = await trx.selectFrom('turno_caixa').selectAll().where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
  if (!t) throw new ErroDeRegra('caixa_fechado', 'Não há turno de caixa aberto', 409);
  return t;
}

export const aberturaSchema = z.object({
  periodo: z.enum(['dia', 'noite']),
  fundoContado: z.number().int().min(0),
  justificativa: z.string().trim().nullish().transform((v) => v || null),
});

/**
 * FIN-009 e C-Q07: quem assume conta o dinheiro real e informa o fundo. Se não bater com o que
 * o turno anterior deixou, a justificativa é obrigatória, mas a abertura não é bloqueada.
 */
export async function abrirCaixa(db: Db, ator: Ator, entrada: z.input<typeof aberturaSchema>, instante = new Date()): Promise<Turno> {
  if (!pode(ator, 'cx_proprio')) throw semPermissao('Você não tem permissão para abrir o caixa');
  const d = aberturaSchema.parse(entrada);
  const id = await db.transaction().execute(async (trx) => {
    if (await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).executeTakeFirst()) {
      throw new ErroDeRegra('caixa_aberto', 'Já há um turno de caixa aberto (EST-01)', 409);
    }
    const anterior = await trx.selectFrom('turno_caixa').select('encontrado_centavos').where('fechado_em', 'is not', null).orderBy('fechado_em', 'desc').limit(1).executeTakeFirst();
    const esperado = anterior?.encontrado_centavos ?? null;
    if (esperado !== null && esperado !== d.fundoContado && !d.justificativa) {
      // CX-001: contou às cegas; só agora mostra quanto ficou e a diferença.
      const dif = d.fundoContado - esperado;
      const reais = (c: number) => `R$ ${(Math.abs(c) / 100).toFixed(2).replace('.', ',')}`;
      throw new ErroDeRegra('justificativa_obrigatoria', `Você contou ${reais(d.fundoContado)} e o turno anterior deixou ${reais(esperado)} (${reais(dif)} a ${dif < 0 ? 'menos' : 'mais'}). Explique a diferença para abrir.`);
    }
    const { id } = await trx
      .insertInto('turno_caixa')
      .values({ periodo: d.periodo, aberto_por: ator.id, aberto_em: instante, fundo_contado_centavos: d.fundoContado, fundo_esperado_centavos: esperado, justificativa_abertura: d.justificativa })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'caixa.abrir',
      entidade: 'turno_caixa',
      entidade_id: id,
      motivo: d.justificativa,
      depois: { fundoContado: d.fundoContado, fundoEsperado: esperado },
    });
    return id;
  });
  return carregarTurno(db, id, contaAsCegas(ator));
}

export const movimentoSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('suprimento'), valor: centavos, descricao: texto, ocorridoEm: z.coerce.date().nullish() }),
  z.object({ tipo: z.literal('sangria'), valor: centavos, descricao: texto, destino: texto, ocorridoEm: z.coerce.date().nullish() }),
  z.object({ tipo: z.literal('despesa'), valor: centavos, descricao: texto, categoria: texto, ocorridoEm: z.coerce.date().nullish() }),
]);
export type NovoMovimento = z.input<typeof movimentoSchema>;

/**
 * Suprimento, sangria e despesa (FIN-008, FIN-010, C-Q07). Sangria e suprimento são movimentos
 * internos, não receita nem despesa. Despesa acima do limite só gera aviso (FIN-010).
 * Com `ocorridoEm`, é lançamento posterior (FIN-067): entre a abertura do turno e agora.
 */
export async function registrarMovimento(db: Db, ator: Ator, entrada: NovoMovimento, instante = new Date()): Promise<{ turno: Turno; aviso: string | null }> {
  const d = movimentoSchema.parse(entrada);
  if (d.tipo === 'despesa' && !pode(ator, 'cx_despesa')) throw semPermissao('Você não tem permissão para pagar despesas pelo caixa');
  const limite = await parametro(db, 'despesa_limite_aviso_centavos', 15_000);
  const aviso = d.tipo === 'despesa' && d.valor > limite ? `Despesa acima do limite de ${(limite / 100).toFixed(2).replace('.', ',')}: fica registrada para os proprietários` : null;
  const turnoId = await db.transaction().execute(async (trx) => {
    const t = await turnoAbertoTravado(trx);
    exigirDono(ator, t);
    const ocorrido = d.ocorridoEm ?? instante;
    if (d.ocorridoEm && (d.ocorridoEm > instante || d.ocorridoEm < t.aberto_em)) {
      throw new ErroDeRegra('horario_invalido', 'O horário real precisa estar entre a abertura do turno e agora (FIN-067)');
    }
    const { id } = await trx
      .insertInto('movimento_caixa')
      .values({
        turno_id: t.id,
        tipo: d.tipo,
        valor_centavos: d.tipo === 'suprimento' ? d.valor : -d.valor,
        descricao: d.descricao,
        categoria: d.tipo === 'despesa' ? d.categoria : null,
        destino: d.tipo === 'sangria' ? d.destino : null,
        autor_id: ator.id,
        ocorrido_em: ocorrido,
        lancado_depois: !!d.ocorridoEm,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: `caixa.${d.tipo}`, entidade: 'movimento_caixa', entidade_id: id, motivo: aviso, depois: d });
    return t.id;
  });
  return { turno: await carregarTurno(db, turnoId, contaAsCegas(ator)), aviso };
}

/**
 * Corrigir um movimento é lançar o oposto, vinculado e com motivo (FIN-050, invariante 9).
 * É o "Desfazer" da tela. Movimento de venda e de entregador é corrigido no pagamento ou no acerto.
 */
export async function reverterMovimento(db: Db, ator: Ator, movimentoId: string, motivo: string, instante = new Date()): Promise<Turno> {
  const m = texto.parse(motivo);
  const turnoId = await db.transaction().execute(async (trx) => {
    const t = await turnoAbertoTravado(trx);
    exigirDono(ator, t);
    const mov = await trx.selectFrom('movimento_caixa').selectAll().where('id', '=', movimentoId).executeTakeFirst();
    if (!mov || mov.turno_id !== t.id) throw naoEncontrado('Movimento do turno aberto');
    if (!['suprimento', 'sangria', 'despesa'].includes(mov.tipo)) throw new ErroDeRegra('nao_reversivel', 'Este movimento é corrigido no pagamento ou no acerto do entregador');
    if (await trx.selectFrom('movimento_caixa').select('id').where('reverte_id', '=', movimentoId).executeTakeFirst()) {
      throw new ErroDeRegra('ja_revertido', 'Este movimento já foi desfeito', 409);
    }
    const { id } = await trx
      .insertInto('movimento_caixa')
      .values({ turno_id: t.id, tipo: 'reversao', valor_centavos: -mov.valor_centavos, descricao: `Desfeito: ${mov.descricao} (${m})`, autor_id: ator.id, ocorrido_em: instante, reverte_id: mov.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'caixa.reverter', entidade: 'movimento_caixa', entidade_id: id, motivo: m, antes: mov });
    return t.id;
  });
  return carregarTurno(db, turnoId, contaAsCegas(ator));
}

export const fechamentoSchema = z.object({
  /** Com a contagem conferida (CX-001), vale a última conferida; sem ela, este valor. */
  encontrado: z.number().int().min(0).nullish(),
  motivo: z.enum(['sei', 'nao']).nullish(),
  justificativa: z.string().trim().nullish().transform((v) => v || null),
  /** C-Q07: sangria do excedente, opcional, feita antes de fechar. */
  sangria: z.object({ valor: centavos, destino: texto }).nullish(),
});

/**
 * Fechar o turno (FIN-007): sobra ou falta exige motivo; "sei" exige a justificativa e "não sei" é
 * aceito. Não bloqueia o próximo turno. O que fica na gaveta (contado − sangria) é o fundo
 * esperado da próxima abertura.
 */
export async function fecharCaixa(db: Db, ator: Ator, entrada: z.input<typeof fechamentoSchema>, instante = new Date()): Promise<Turno> {
  const d = fechamentoSchema.parse(entrada);
  const turnoId = await db.transaction().execute(async (trx) => {
    const t = await turnoAbertoTravado(trx);
    exigirDono(ator, t);
    const turno = await carregarTurno(trx, t.id);
    // CX-001: conferida a contagem, vale a última; sem conferir, o valor informado (contado às cegas do mesmo jeito).
    const contado = t.contagens > 0 ? t.ultima_contagem_centavos : d.encontrado;
    if (contado == null) throw new ErroDeRegra('contagem_obrigatoria', 'Conte o dinheiro da gaveta antes de fechar');
    if (d.sangria && d.sangria.valor > contado) throw new ErroDeRegra('dados_invalidos', 'A sangria não pode passar do dinheiro contado');
    const esperadoTurno = turno.esperado ?? 0;
    const diferenca = contado - esperadoTurno;
    if (diferenca !== 0) {
      if (!d.motivo) throw new ErroDeRegra('motivo_obrigatorio', 'Há diferença no caixa: diga se sabe o motivo');
      if (d.motivo === 'sei' && !d.justificativa) throw new ErroDeRegra('justificativa_obrigatoria', 'Explique a diferença');
    }
    let encontrado = contado;
    let esperado = esperadoTurno;
    if (d.sangria) {
      await trx
        .insertInto('movimento_caixa')
        .values({ turno_id: t.id, tipo: 'sangria', valor_centavos: -d.sangria.valor, descricao: 'Sangria no fechamento', destino: d.sangria.destino, autor_id: ator.id, ocorrido_em: instante })
        .execute();
      encontrado -= d.sangria.valor;
      esperado -= d.sangria.valor;
    }
    await trx
      .updateTable('turno_caixa')
      .set({
        fechado_por: ator.id,
        fechado_em: instante,
        esperado_centavos: esperado,
        encontrado_centavos: encontrado,
        motivo_diferenca: diferenca === 0 ? null : (d.motivo ?? null),
        justificativa_fechamento: diferenca === 0 ? null : d.justificativa,
      })
      .where('id', '=', t.id)
      .execute();
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'caixa.fechar',
      entidade: 'turno_caixa',
      entidade_id: t.id,
      motivo: d.justificativa,
      depois: { esperado: esperadoTurno, contado, primeiraContagem: t.primeira_contagem_centavos, diferenca, sangria: d.sangria ?? null, ficaNaGaveta: encontrado },
    });
    return t.id;
  });
  return carregarTurno(db, turnoId);
}

/**
 * CX-001: contou o dinheiro às cegas e tocou em "Conferir": só agora vê esperado e diferença. Pode
 * contar de novo uma vez; a primeira contagem fica guardada para os proprietários.
 */
export async function conferirContagem(db: Db, ator: Ator, entrada: unknown, instante = new Date()): Promise<Turno> {
  const { encontrado } = z.object({ encontrado: z.number().int().min(0) }).parse(entrada);
  const turnoId = await db.transaction().execute(async (trx) => {
    const t = await turnoAbertoTravado(trx);
    exigirDono(ator, t);
    if (t.contagens >= 2) throw new ErroDeRegra('recontagem_usada', 'Você já contou de novo uma vez: feche com essa contagem e registre a diferença', 409);
    await trx
      .updateTable('turno_caixa')
      .set({ contagens: t.contagens + 1, ultima_contagem_centavos: encontrado, ...(t.contagens === 0 && { primeira_contagem_centavos: encontrado }) })
      .where('id', '=', t.id)
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: t.contagens === 0 ? 'caixa.conferir' : 'caixa.recontar', entidade: 'turno_caixa', entidade_id: t.id, antes: { contagem: t.ultima_contagem_centavos }, depois: { contagem: encontrado, em: instante } });
    return t.id;
  });
  return carregarTurno(db, turnoId);
}

/** CX-001, FIN-016: devoluções ao cliente pedidas e ainda não feitas, para o caixa confirmar a saída. */
export async function devolucoesPendentes(db: Kysely<Database>) {
  const linhas = await db
    .selectFrom('devolucao as d')
    .leftJoin('pedido as p', 'p.id', 'd.pedido_id')
    .leftJoin('comanda as c', 'c.id', 'd.comanda_id')
    .innerJoin('pessoa as quem', 'quem.id', 'd.pedido_por')
    .select(['d.id', 'd.valor_centavos', 'd.meio', 'd.motivo', 'd.pedido_em', 'p.numero', 'c.mesa', 'd.comanda_id', 'quem.nome as pedidaPor'])
    .where('d.confirmado_em', 'is', null)
    .orderBy('d.pedido_em')
    .execute();
  const numeroDaComanda = async (comandaId: string) =>
    (await db.selectFrom('pedido').select('numero').where('comanda_id', '=', comandaId).orderBy('numero').limit(1).executeTakeFirst())?.numero ?? null;
  return Promise.all(
    linhas.map(async (l) => ({
      id: l.id,
      valor: l.valor_centavos,
      meio: l.meio,
      motivo: l.motivo,
      pedidaEm: l.pedido_em,
      pedidaPor: l.pedidaPor,
      conta: l.numero != null ? `Pedido #${l.numero}` : `Mesa ${l.mesa ?? ''}`,
      /** Para abrir a conta e confirmar por lá. */
      numero: l.numero ?? (l.comanda_id ? await numeroDaComanda(l.comanda_id) : null),
    })),
  );
}

/** Fechamentos anteriores: os próprios, ou todos com "Ver fechamentos de outros turnos". */
export async function historicoDeFechamentos(db: Kysely<Database>, ator: Ator, limite = 20): Promise<Turno[]> {
  let q = db.selectFrom('turno_caixa').select('id').where('fechado_em', 'is not', null).orderBy('fechado_em', 'desc').limit(limite);
  if (!pode(ator, 'cx_outros')) q = q.where('aberto_por', '=', ator.id);
  const ids = await q.execute();
  return Promise.all(ids.map((r) => carregarTurno(db, r.id)));
}

/**
 * REL-007 (e): um caixa do relatório, aberto: cada lançamento, a conferência e o que o turno
 * recebeu fora da gaveta. Só com "Ver financeiro e relatórios"; aqui nada fica às cegas.
 */
export async function caixaDoRelatorio(db: Kysely<Database>, ator: Ator, turnoId: string) {
  if (!pode(ator, 'fin_ver')) throw semPermissao('Você não tem acesso a financeiro e relatórios');
  const turno = await carregarTurno(db, turnoId);
  return { turno, foraDaGaveta: await recebidoForaDaGaveta(db, turno) };
}

/** FIN-007: o proprietário dá ciência da diferença de um fechamento. */
export async function reconhecerDiferenca(db: Db, ator: Ator, turnoId: string): Promise<Turno> {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários dão ciência das diferenças de caixa');
  await db.transaction().execute(async (trx) => {
    const t = await trx.selectFrom('turno_caixa').selectAll().where('id', '=', turnoId).forUpdate().executeTakeFirst();
    if (!t || !t.fechado_em) throw naoEncontrado('Fechamento');
    if (t.reconhecido_em) return;
    await trx.updateTable('turno_caixa').set({ reconhecido_por: ator.id, reconhecido_em: new Date() }).where('id', '=', turnoId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'caixa.reconhecer', entidade: 'turno_caixa', entidade_id: turnoId });
  });
  return carregarTurno(db, turnoId);
}

/**
 * Seção 5.2: o que o turno recebeu fora da gaveta (Pix, cartão, vale e o que ficou com os
 * entregadores), para conferência no fechamento. Não entra no esperado da gaveta.
 */
export async function recebidoForaDaGaveta(db: Kysely<Database>, turno: { abertoEm: Date; fechadoEm: Date | null }) {
  const linhas = await db
    .selectFrom('pagamento')
    .select(['meio', 'destino', (eb) => eb.fn.sum<number>('valor_centavos').as('valor')])
    .where('destino', '<>', 'caixa')
    .where('ocorrido_em', '>=', turno.abertoEm)
    .$call((q) => (turno.fechadoEm ? q.where('ocorrido_em', '<=', turno.fechadoEm) : q))
    .groupBy(['meio', 'destino'])
    .execute();
  const soma = (f: (l: (typeof linhas)[number]) => boolean) => linhas.filter(f).reduce((t, l) => t + Number(l.valor), 0);
  return [
    { nome: 'Pix', valor: soma((l) => l.meio === 'pix' && l.destino !== 'entregador') },
    { nome: 'Cartão de crédito', valor: soma((l) => l.meio === 'credito') },
    { nome: 'Cartão de débito', valor: soma((l) => l.meio === 'debito') },
    { nome: 'Vale-refeição', valor: soma((l) => l.meio === 'vale') },
    { nome: 'Com os entregadores', valor: soma((l) => l.destino === 'entregador') },
  ];
}

export async function categoriasDespesa(db: Kysely<Database>): Promise<string[]> {
  return parametro(db, 'categorias_despesa', ['Outros']);
}
