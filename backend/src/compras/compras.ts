import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { horaLocal } from '../catalogo/preco.ts';
import type { Db } from '../db/index.ts';
import type { CategoriaEstoque, Database, UnidadeEstoque } from '../db/schema.ts';
import { ErroDeRegra, existe, naoEncontrado, semPermissao } from '../erros.ts';
import { parametro } from '../pedidos/pedidos.ts';

const texto = z.string().trim().min(1);
const opcional = z.string().trim().nullish().transform((v) => v || null);
const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');

/** COM-001: compras, fornecedores e estoque são de quem tem acesso total ou do gerente. */
function exigirGestao(ator: Ator) {
  if (!(temAcessoTotal(ator.perfil) || ator.perfil === 'gerente')) throw semPermissao('Só proprietários e gerentes mexem em compras e estoque');
}

const normalizar = (nome: string) =>
  nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\b(ltda|me|epp|eireli|s\.?a)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// ── Fornecedores (FIN-030, FIN-031) ────────────────────────────────────────

export const fornecedorSchema = z.object({
  nome: texto,
  documento: z
    .string()
    .nullish()
    .transform((v) => (v ? v.replace(/\D/g, '') || null : null))
    .refine((v) => !v || v.length === 11 || v.length === 14, 'CPF tem 11 números e CNPJ 14'),
  contato: opcional,
  observacoes: opcional,
  condicaoPadrao: opcional,
  /** Já há fornecedor com nome parecido e a pessoa confirmou que é outro. */
  confirmarParecido: z.boolean().default(false),
});

export async function criarFornecedor(db: Db, ator: Ator, entrada: z.input<typeof fornecedorSchema>): Promise<{ id: string }> {
  exigirGestao(ator);
  const d = fornecedorSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    if (d.documento && (await trx.selectFrom('fornecedor').select('id').where('documento', '=', d.documento).executeTakeFirst())) {
      throw new ErroDeRegra('documento_repetido', 'Já existe um fornecedor com este CPF ou CNPJ', 409);
    }
    if (!d.confirmarParecido) {
      const alvo = normalizar(d.nome);
      const todos = await trx.selectFrom('fornecedor').select('nome').execute();
      const parecido = todos.find((f) => {
        const n = normalizar(f.nome);
        return n === alvo || (alvo.length >= 4 && (n.includes(alvo) || alvo.includes(n)));
      });
      if (parecido) throw new ErroDeRegra('nome_parecido', `Já existe "${parecido.nome}". É outro fornecedor?`, 409);
    }
    const { id } = await trx
      .insertInto('fornecedor')
      .values({ nome: d.nome, documento: d.documento, contato: d.contato, observacoes: d.observacoes, condicao_padrao: d.condicaoPadrao, criado_por: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'fornecedor.criar', entidade: 'fornecedor', entidade_id: id, depois: d });
    return { id };
  });
}

export interface CompraResumo {
  id: string | null;
  data: string;
  titulo: string;
  detalhe: string;
  forma: string;
  valor: number;
}

export async function listarFornecedores(db: Kysely<Database>, ator: Ator, instante = new Date()) {
  exigirGestao(ator);
  const mes = horaLocal(instante).data.slice(0, 7);
  const fornecedores = await db.selectFrom('fornecedor').selectAll().where('ativo', '=', true).orderBy('nome').execute();
  const contas = await db
    .selectFrom('conta_pagar as c')
    .leftJoin('conta_pagar_pagamento as p', 'p.conta_pagar_id', 'c.id')
    .select(['c.id', 'c.fornecedor_id', 'c.compra_id', 'c.valor_centavos', 'c.vencimento', 'c.descricao', 'c.parcelas', 'c.criada_em', sql<number>`coalesce(sum(p.valor_centavos), 0)::int`.as('pago'), sql<string | null>`max(p.origem)`.as('origem')])
    .where('c.fornecedor_id', 'is not', null)
    .where('c.cancelada_em', 'is', null)
    .groupBy('c.id')
    .execute();
  // Histórico da tela: as compras do último ano bastam (mostra 15 e o total do mês); a última compra vem à parte.
  const umAnoAtras = new Date(instante.getTime() - 366 * 86_400_000).toISOString().slice(0, 10);
  const [compras, ultimas] = await Promise.all([
    db
      .selectFrom('compra as c')
      .leftJoin('pessoa as r', 'r.id', 'c.recebida_por')
      .select(['c.id', 'c.fornecedor_id', 'c.numero_nota', 'c.emitida_em', 'c.total_centavos', 'c.recebida_em', 'r.nome as recebida_por'])
      .where('c.cancelada_em', 'is', null)
      .where('c.emitida_em', '>=', umAnoAtras)
      .orderBy('c.emitida_em', 'desc')
      .execute(),
    db.selectFrom('compra').select(['fornecedor_id', sql<string>`max(emitida_em)::text`.as('ultima')]).where('cancelada_em', 'is', null).groupBy('fornecedor_id').execute(),
  ]);
  const itens = compras.length
    ? await db
        .selectFrom('compra_item')
        .select(['compra_id', sql<number>`count(*)::int`.as('n')])
        .where('compra_id', 'in', compras.map((c) => c.id))
        .groupBy('compra_id')
        .execute()
    : [];
  const nItens = new Map(itens.map((i) => [i.compra_id, i.n]));
  const agrupar = <T,>(lista: T[], chave: (x: T) => string | null) => {
    const m = new Map<string, T[]>();
    for (const x of lista) {
      const k = chave(x);
      if (k) m.set(k, [...(m.get(k) ?? []), x]);
    }
    return m;
  };
  const contasDe = agrupar(contas, (c) => c.fornecedor_id);
  const comprasDe = agrupar(compras, (c) => c.fornecedor_id);
  const ultimaDe = new Map(ultimas.map((u) => [u.fornecedor_id, u.ultima]));
  const pendencias = await db
    .selectFrom('pendencia_fornecedor as p')
    .innerJoin('compra as c', 'c.id', 'p.compra_id')
    .innerJoin('compra_item as i', 'i.id', 'p.compra_item_id')
    .select(['p.id', 'c.fornecedor_id', 'c.numero_nota', 'i.descricao', 'p.quantidade_mil', 'p.valor_centavos'])
    .where('p.resolvida_em', 'is', null)
    .execute();
  return fornecedores.map((f) => {
    const minhas = contasDe.get(f.id) ?? [];
    const minhasCompras = comprasDe.get(f.id) ?? [];
    const emAberto = minhas.reduce((t, c) => t + Math.max(0, c.valor_centavos - c.pago), 0);
    const vencidas = minhas.filter((c) => c.pago < c.valor_centavos && c.vencimento < horaLocal(instante).data).length;
    const aVista = minhas.filter((c) => !c.compra_id);
    const historico: CompraResumo[] = [
      ...minhasCompras.map((c) => {
        const parcelas = minhas.filter((x) => x.compra_id === c.id);
        const pend = pendencias.filter((p) => p.numero_nota === c.numero_nota && p.fornecedor_id === f.id);
        return {
          id: c.id,
          data: c.emitida_em,
          titulo: `${c.numero_nota ? `NF-e ${c.numero_nota}` : 'Compra'}, ${nItens.get(c.id) ?? 0} itens`,
          detalhe: c.recebida_em ? `Conferida por ${c.recebida_por}${pend.length ? `, faltou ${pend.map((p) => p.descricao).join(', ')}` : ''}` : 'Aguardando a conferência',
          forma: parcelas.length > 1 ? `Boleto ${parcelas.length}x` : parcelas[0]?.origem === 'caixa' ? 'Dinheiro do caixa' : parcelas[0] && parcelas[0].pago >= parcelas[0].valor_centavos ? 'Paga na hora' : 'Boleto',
          valor: c.total_centavos,
        };
      }),
      ...aVista.map((c) => ({ id: null, data: horaLocal(c.criada_em).data, titulo: c.descricao ?? 'Compra', detalhe: c.pago >= c.valor_centavos ? 'Paga na hora' : 'A pagar', forma: c.origem === 'caixa' ? 'Dinheiro do caixa' : 'Conta', valor: c.valor_centavos })),
    ].sort((a, b) => b.data.localeCompare(a.data));
    return {
      id: f.id,
      nome: f.nome,
      documento: f.documento,
      contato: f.contato,
      observacoes: f.observacoes,
      condicaoPadrao: f.condicao_padrao,
      emAberto,
      contasEmAberto: minhas.filter((c) => c.pago < c.valor_centavos).length,
      vencidas,
      compradoNoMes: historico.filter((h) => h.data.startsWith(mes)).reduce((t, h) => t + h.valor, 0),
      // A mais recente entre a última nota (de qualquer época) e o histórico (que inclui compras pagas na hora).
      ultimaCompra: [ultimaDe.get(f.id), historico[0]?.data].filter((d): d is string => !!d).sort().at(-1) ?? null,
      historico: historico.slice(0, 15),
      pendencias: pendencias.filter((p) => p.fornecedor_id === f.id).map((p) => ({ id: p.id, nota: p.numero_nota, item: p.descricao, quantidade: p.quantidade_mil, valor: p.valor_centavos })),
    };
  });
}

// ── Estoque (FIN-020 a FIN-027) ────────────────────────────────────────────

export interface ItemEstoque {
  id: string;
  nome: string;
  categoria: CategoriaEstoque;
  unidade: UnidadeEstoque;
  /** Milésimos da unidade (1 kg = 1000). */
  saldo: number;
  minimo: number;
  abaixoDoMinimo: boolean;
  /** Custo médio por unidade, em centavos (com fração). */
  custoMedio: number;
  ultimaContagem: { em: Date; por: string } | null;
  /** FIN-024: validade de referência (aaaa-mm-dd) e se está perto ou passou (aviso, sem bloqueio). */
  validade: string | null;
  validadeSituacao: 'ok' | 'perto' | 'vencida' | null;
  /** C-12: produtos do cardápio que baixam este item na venda. */
  produtos: Array<{ id: string; nome: string; quantidade: number }>;
  movimentos: Array<{ tipo: string; quantidade: number; descricao: string; em: Date; autor: string }>;
}

export async function listarEstoque(db: Kysely<Database>, ator: Ator, ids?: string[], instante = new Date()): Promise<ItemEstoque[]> {
  exigirGestao(ator);
  const avisoDias = await parametro(db, 'validade_aviso_dias', 3);
  const hoje = horaLocal(instante).data;
  let q = db.selectFrom('item_estoque').selectAll().where('ativo', '=', true).orderBy('nome');
  if (ids) q = q.where('id', 'in', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  const itens = await q.execute();
  if (!itens.length) return [];
  const movs = await db
    .selectFrom('movimento_estoque as m')
    .leftJoin('pessoa', 'pessoa.id', 'm.autor_id')
    .leftJoin('compra_item as ci', 'ci.id', 'm.compra_item_id')
    .leftJoin('compra as c', 'c.id', 'ci.compra_id')
    .leftJoin('fornecedor as f', 'f.id', 'c.fornecedor_id')
    .select(['m.item_id', 'm.tipo', 'm.quantidade_mil', 'm.motivo', 'm.esperado_mil', 'm.ocorrido_em', 'pessoa.nome as autor', 'c.numero_nota', 'f.nome as fornecedor'])
    .where('m.item_id', 'in', itens.map((i) => i.id))
    .orderBy('m.ocorrido_em', 'desc')
    .execute();
  const ligados = await db
    .selectFrom('produto')
    .select(['id', 'nome', 'estoque_item_id', 'estoque_quantidade_mil'])
    .where('estoque_item_id', 'in', itens.map((i) => i.id))
    .where('controla_estoque', '=', true)
    .where('ativo', '=', true)
    .execute();
  return itens.map((i) => {
    const meus = movs.filter((m) => m.item_id === i.id);
    const saldo = meus.reduce((t, m) => t + m.quantidade_mil, 0);
    const contagem = meus.find((m) => m.tipo === 'contagem');
    return {
      id: i.id,
      nome: i.nome,
      categoria: i.categoria,
      unidade: i.unidade,
      saldo,
      minimo: i.minimo_mil,
      abaixoDoMinimo: saldo < i.minimo_mil,
      custoMedio: Number(i.custo_medio) / 100,
      ultimaContagem: contagem ? { em: contagem.ocorrido_em, por: contagem.autor ?? 'Cardápio digital' } : null,
      validade: i.validade,
      validadeSituacao: situacaoDaValidade(i.validade, hoje, avisoDias),
      produtos: ligados.filter((p) => p.estoque_item_id === i.id).map((p) => ({ id: p.id, nome: p.nome, quantidade: p.estoque_quantidade_mil })),
      movimentos: meus.slice(0, 12).map((m) => ({
        tipo: m.tipo,
        quantidade: m.quantidade_mil,
        descricao:
          m.tipo === 'entrada_compra'
            ? `${m.numero_nota ? `NF-e ${m.numero_nota}` : 'Compra'}, ${m.fornecedor ?? ''}`
            : m.tipo === 'contagem'
              ? `Contagem, eram ${fmt(m.esperado_mil ?? 0, i.unidade)} no sistema`
              : (m.motivo ?? ''),
        em: m.ocorrido_em,
        autor: m.autor ?? 'Cardápio digital',
      })),
    };
  });
}

const fmt = (mil: number, u: UnidadeEstoque) => (u === 'un' ? `${mil / 1000} un` : `${(mil / 1000).toFixed(3).replace('.', ',')} ${u}`);

export const itemSchema = z.object({
  nome: texto,
  categoria: z.enum(['bebida', 'ingrediente', 'embalagem', 'limpeza', 'outro']),
  unidade: z.enum(['un', 'kg', 'l']),
  minimo: z.number().int().min(0).default(0),
});

export async function criarItemEstoque(db: Db, ator: Ator, entrada: z.input<typeof itemSchema>): Promise<ItemEstoque> {
  exigirGestao(ator);
  const d = itemSchema.parse(entrada);
  const id = await db.transaction().execute(async (trx) => {
    if (await trx.selectFrom('item_estoque').select('id').where(sql<boolean>`lower(nome) = lower(${d.nome})`).executeTakeFirst()) {
      throw new ErroDeRegra('nome_repetido', 'Já existe um item de estoque com esse nome', 409);
    }
    const { id } = await trx
      .insertInto('item_estoque')
      .values({ nome: d.nome, categoria: d.categoria, unidade: d.unidade, minimo_mil: d.minimo, criado_por: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'estoque.criar_item', entidade: 'item_estoque', entidade_id: id, depois: d });
    return id;
  });
  return existe((await listarEstoque(db, ator, [id]))[0], 'Item do estoque');
}

export async function definirMinimo(db: Db, ator: Ator, itemId: string, minimo: number): Promise<ItemEstoque> {
  exigirGestao(ator);
  const m = z.number().int().min(0).parse(minimo);
  await db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('item_estoque').select('minimo_mil').where('id', '=', itemId).executeTakeFirst();
    if (!antes) throw naoEncontrado('Item');
    await trx.updateTable('item_estoque').set({ minimo_mil: m }).where('id', '=', itemId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'estoque.minimo', entidade: 'item_estoque', entidade_id: itemId, antes, depois: { minimo_mil: m } });
  });
  return existe((await listarEstoque(db, ator, [itemId]))[0], 'Item do estoque');
}

/** FIN-024: perto quando faltam `avisoDias` dias ou menos; vencida depois do dia. */
export function situacaoDaValidade(validade: string | null, hoje: string, avisoDias: number): ItemEstoque['validadeSituacao'] {
  if (!validade) return null;
  if (validade < hoje) return 'vencida';
  const dias = Math.round((Date.parse(`${validade}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86_400_000);
  return dias <= avisoDias ? 'perto' : 'ok';
}

/** FIN-024: a data de validade de referência do item, manual (nula tira). */
export async function definirValidade(db: Db, ator: Ator, itemId: string, validade: string | null): Promise<ItemEstoque> {
  exigirGestao(ator);
  const v = z.iso.date().nullable().parse(validade);
  await db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('item_estoque').select('validade').where('id', '=', itemId).executeTakeFirst();
    if (!antes) throw naoEncontrado('Item');
    await trx.updateTable('item_estoque').set({ validade: v }).where('id', '=', itemId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'estoque.validade', entidade: 'item_estoque', entidade_id: itemId, antes, depois: { validade: v } });
  });
  return existe((await listarEstoque(db, ator, [itemId]))[0], 'Item do estoque');
}

async function saldoDe(trx: Kysely<Database>, itemId: string): Promise<number> {
  const r = await trx.selectFrom('movimento_estoque').select(sql<number>`coalesce(sum(quantidade_mil), 0)::int`.as('s')).where('item_id', '=', itemId).executeTakeFirstOrThrow();
  return r.s;
}

async function travarItem(trx: Kysely<Database>, itemId: string) {
  const i = await trx.selectFrom('item_estoque').selectAll().where('id', '=', itemId).forUpdate().executeTakeFirst();
  if (!i) throw naoEncontrado('Item de estoque');
  return i;
}

/**
 * FIN-021: contagem com esperado, contado e diferença; o ajuste é a diferença, nunca o saldo
 * sobrescrito. Sem ajuste repetido: contar de novo o mesmo número não muda nada.
 */
export async function contarEstoque(db: Db, ator: Ator, itemId: string, contado: number, observacao?: string | null): Promise<ItemEstoque> {
  exigirGestao(ator);
  const c = z.number().int().min(0).parse(contado);
  await db.transaction().execute(async (trx) => {
    await travarItem(trx, itemId);
    const esperado = await saldoDe(trx, itemId);
    await trx
      .insertInto('movimento_estoque')
      .values({ item_id: itemId, tipo: 'contagem', quantidade_mil: c - esperado, esperado_mil: esperado, contado_mil: c, motivo: observacao?.trim() || null, autor_id: ator.id })
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'estoque.contagem', entidade: 'item_estoque', entidade_id: itemId, antes: { saldo: esperado }, depois: { contado: c, diferenca: c - esperado } });
  });
  return existe((await listarEstoque(db, ator, [itemId]))[0], 'Item do estoque');
}

/** FIN-020: perda, quebra ou vencimento, com motivo; sem lançamento financeiro. */
export async function registrarPerda(db: Db, ator: Ator, itemId: string, quantidade: number, motivo: string): Promise<ItemEstoque> {
  exigirGestao(ator);
  const q = z.number().int().positive().parse(quantidade);
  const m = texto.parse(motivo);
  await db.transaction().execute(async (trx) => {
    await travarItem(trx, itemId);
    const { id } = await trx.insertInto('movimento_estoque').values({ item_id: itemId, tipo: 'perda', quantidade_mil: -q, motivo: m, autor_id: ator.id }).returning('id').executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'estoque.perda', entidade: 'movimento_estoque', entidade_id: id, motivo: m, depois: { item: itemId, quantidade: q } });
  });
  return existe((await listarEstoque(db, ator, [itemId]))[0], 'Item do estoque');
}

// ── Compras (FIN-018, FIN-026, FIN-027, C-Q05, C-Q08) ──────────────────────

const itemCompraSchema = z.object({
  descricao: texto,
  itemEstoqueId: z.uuid().nullish(),
  unidadeCompra: texto,
  /** Na unidade da nota, em milésimos (8 fardos = 8000). */
  quantidade: z.number().int().positive(),
  /** Unidades base por unidade da nota, em milésimos (fardo de 6 = 6000). */
  fator: z.number().int().positive().default(1000),
  total: z.number().int().min(0),
});

export const compraSchema = z
  .object({
    fornecedorId: z.uuid(),
    numeroNota: opcional,
    chaveNfe: z
      .string()
      .nullish()
      .transform((v) => (v ? v.replace(/\D/g, '') || null : null)),
    emitidaEm: z.iso.date(),
    categoria: texto,
    itens: z.array(itemCompraSchema).min(1).max(200),
    /** C-Q08: em compra com nota, valem as datas e os valores do fornecedor. */
    parcelas: z.array(z.object({ valor: z.number().int().positive(), vencimento: z.iso.date() })).min(1).max(48),
  })
  .refine((c) => c.parcelas.reduce((t, p) => t + p.valor, 0) === c.itens.reduce((t, i) => t + i.total, 0), { message: 'As parcelas precisam somar o total da nota', path: ['parcelas'] });

/**
 * FIN-018: registrar a compra cria as contas a pagar pelo valor da nota e não mexe no estoque;
 * só o recebimento conferido mexe (critério 10). A mesma NF-e não entra duas vezes.
 */
export async function registrarCompra(db: Db, ator: Ator, entrada: z.input<typeof compraSchema>): Promise<{ id: string }> {
  exigirGestao(ator);
  const d = compraSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const f = await trx.selectFrom('fornecedor').select(['id', 'nome']).where('id', '=', d.fornecedorId).executeTakeFirst();
    if (!f) throw naoEncontrado('Fornecedor');
    if (d.chaveNfe && (await trx.selectFrom('compra').select('id').where('chave_nfe', '=', d.chaveNfe).executeTakeFirst())) {
      throw new ErroDeRegra('nota_repetida', 'Esta nota fiscal já foi lançada', 409);
    }
    const total = d.itens.reduce((t, i) => t + i.total, 0);
    const { id } = await trx
      .insertInto('compra')
      .values({ fornecedor_id: f.id, numero_nota: d.numeroNota, chave_nfe: d.chaveNfe, emitida_em: d.emitidaEm, categoria: d.categoria, total_centavos: total, criada_por: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .insertInto('compra_item')
      .values(d.itens.map((i, ordem) => ({ compra_id: id, ordem, descricao: i.descricao, item_estoque_id: i.itemEstoqueId ?? null, unidade_compra: i.unidadeCompra, quantidade_compra_mil: i.quantidade, fator_mil: i.fator, total_centavos: i.total })))
      .execute();
    const grupo = crypto.randomUUID();
    await trx
      .insertInto('conta_pagar')
      .values(
        d.parcelas.map((p, i) => ({
          fornecedor: f.nome,
          descricao: d.numeroNota ? `NF-e ${d.numeroNota}` : 'Compra',
          categoria: d.categoria,
          valor_centavos: p.valor,
          vencimento: p.vencimento,
          grupo_id: grupo,
          parcela: i + 1,
          parcelas: d.parcelas.length,
          criada_por: ator.id,
          fornecedor_id: f.id,
          compra_id: id,
        })),
      )
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'compra.registrar', entidade: 'compra', entidade_id: id, depois: d });
    return { id };
  });
}

export const recebimentoSchema = z.object({
  itens: z.array(z.object({ compraItemId: z.uuid(), recebido: z.number().int().min(0), itemEstoqueId: z.uuid().nullish() })).min(1),
});

/**
 * Conferência do que chegou (FIN-018, FIN-026, C-Q05): entra no estoque a quantidade recebida, na
 * unidade base, com o custo médio ponderado (FIN-027). A falta vira pendência com o fornecedor; a
 * conta a pagar continua pelo valor da nota. Todo item precisa estar ligado a um item de estoque.
 */
export async function receberCompra(db: Db, ator: Ator, compraId: string, entrada: z.input<typeof recebimentoSchema>, instante = new Date()): Promise<{ entradas: number; pendencias: number }> {
  exigirGestao(ator);
  const d = recebimentoSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const c = await trx.selectFrom('compra').selectAll().where('id', '=', compraId).forUpdate().executeTakeFirst();
    if (!c || c.cancelada_em) throw naoEncontrado('Compra');
    if (c.recebida_em) throw new ErroDeRegra('ja_recebida', 'Esta compra já foi conferida', 409);
    const itens = await trx.selectFrom('compra_item').selectAll().where('compra_id', '=', compraId).orderBy('ordem').execute();
    let pendencias = 0;
    for (const item of itens) {
      const conf = d.itens.find((x) => x.compraItemId === item.id);
      if (!conf) throw new ErroDeRegra('conferencia_incompleta', `Falta conferir "${item.descricao}"`);
      const estoqueId = conf.itemEstoqueId ?? item.item_estoque_id;
      if (!estoqueId) throw new ErroDeRegra('item_sem_vinculo', `Ligue "${item.descricao}" a um item do estoque`);
      const est = await travarItem(trx, estoqueId);
      const naNota = Math.round((item.quantidade_compra_mil * item.fator_mil) / 1000);
      // Custo por unidade base, em centésimos de centavo, pelo que a nota cobra.
      const custoUnit = naNota > 0 ? Math.round((item.total_centavos * 100 * 1000) / naNota) : 0;
      if (conf.recebido > 0) {
        const saldo = Math.max(0, await saldoDe(trx, estoqueId));
        const novo = Math.round((saldo * Number(est.custo_medio) + conf.recebido * custoUnit) / (saldo + conf.recebido));
        await trx.updateTable('item_estoque').set({ custo_medio: novo }).where('id', '=', estoqueId).execute();
        await trx.insertInto('movimento_estoque').values({ item_id: estoqueId, tipo: 'entrada_compra', quantidade_mil: conf.recebido, compra_item_id: item.id, autor_id: ator.id, ocorrido_em: instante }).execute();
      }
      await trx.updateTable('compra_item').set({ recebido_mil: conf.recebido, item_estoque_id: estoqueId }).where('id', '=', item.id).execute();
      const falta = naNota - conf.recebido;
      if (falta > 0) {
        pendencias++;
        await trx
          .insertInto('pendencia_fornecedor')
          .values({ compra_id: compraId, compra_item_id: item.id, quantidade_mil: falta, valor_centavos: Math.round((falta * custoUnit) / 100 / 1000) })
          .execute();
      }
    }
    await trx.updateTable('compra').set({ recebida_por: ator.id, recebida_em: instante }).where('id', '=', compraId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'compra.receber', entidade: 'compra', entidade_id: compraId, depois: d });
    return { entradas: d.itens.filter((i) => i.recebido > 0).length, pendencias };
  });
}

export async function detalharCompra(db: Kysely<Database>, ator: Ator, compraId: string) {
  exigirGestao(ator);
  const c = await db.selectFrom('compra').selectAll().where('id', '=', compraId).executeTakeFirst();
  if (!c) throw naoEncontrado('Compra');
  const itens = await db.selectFrom('compra_item').selectAll().where('compra_id', '=', compraId).orderBy('ordem').execute();
  const pend = await db.selectFrom('pendencia_fornecedor').selectAll().where('compra_id', '=', compraId).execute();
  const contas = await db.selectFrom('conta_pagar').select(['id', 'valor_centavos', 'vencimento', 'parcela']).where('compra_id', '=', compraId).orderBy('parcela').execute();
  return {
    id: c.id,
    total: c.total_centavos,
    recebidaEm: c.recebida_em,
    itens: itens.map((i) => ({ id: i.id, descricao: i.descricao, itemEstoqueId: i.item_estoque_id, naNota: Math.round((i.quantidade_compra_mil * i.fator_mil) / 1000), recebido: i.recebido_mil, total: i.total_centavos })),
    pendencias: pend.map((p) => ({ id: p.id, compraItemId: p.compra_item_id, quantidade: p.quantidade_mil, valor: p.valor_centavos, resolucao: p.resolucao })),
    contas: contas.map((x) => ({ id: x.id, valor: x.valor_centavos, vencimento: x.vencimento, parcela: x.parcela })),
  };
}

export const resolucaoSchema = z.object({ resolucao: z.enum(['abatimento', 'credito', 'reembolso', 'entregue_depois']), observacao: opcional });

/** FIN-019, C-Q05: a pendência com o fornecedor se resolve à parte, registrada; sem movimento fictício. */
export async function resolverPendenciaFornecedor(db: Db, ator: Ator, pendenciaId: string, entrada: z.input<typeof resolucaoSchema>): Promise<void> {
  exigirGestao(ator);
  const d = resolucaoSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const p = await trx.selectFrom('pendencia_fornecedor').selectAll().where('id', '=', pendenciaId).forUpdate().executeTakeFirst();
    if (!p) throw naoEncontrado('Pendência');
    if (p.resolvida_em) throw new ErroDeRegra('ja_resolvida', 'Esta pendência já foi resolvida', 409);
    await trx.updateTable('pendencia_fornecedor').set({ resolucao: d.resolucao, observacao: d.observacao, resolvida_por: ator.id, resolvida_em: new Date() }).where('id', '=', p.id).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'fornecedor.resolver_pendencia', entidade: 'pendencia_fornecedor', entidade_id: p.id, antes: p, depois: d });
  });
}

export const compraNaHoraSchema = z
  .object({ chave: z.string().trim().min(8).max(100), fornecedorId: z.uuid(), valor: z.number().int().positive(), descricao: texto, categoria: texto, origem: z.enum(['caixa', 'conta']), contaId: z.uuid().nullish() })
  .refine((c) => c.origem === 'caixa' || c.contaId, { message: 'Escolha a conta', path: ['contaId'] });

/**
 * Compra paga na hora, sem nota eletrônica (prototipada como "Compra paga na hora"): vira conta
 * a pagar do fornecedor já quitada, pelo caixa ou por uma conta. Quem opera o caixa e paga
 * despesas pode registrar a compra em dinheiro.
 */
export async function comprarNaHora(db: Db, ator: Ator, entrada: z.input<typeof compraNaHoraSchema>, instante = new Date()): Promise<void> {
  const d = compraNaHoraSchema.parse(entrada);
  const gestao = temAcessoTotal(ator.perfil) || ator.perfil === 'gerente';
  if (!(gestao || (d.origem === 'caixa' && pode(ator, 'cx_despesa')))) throw semPermissao('Você não tem permissão para registrar compras');
  const hoje = horaLocal(instante).data;
  await db.transaction().execute(async (trx) => {
    if (await trx.selectFrom('conta_pagar_pagamento').select('id').where('chave', '=', d.chave).executeTakeFirst()) return;
    const f = await trx.selectFrom('fornecedor').select(['id', 'nome']).where('id', '=', d.fornecedorId).executeTakeFirst();
    if (!f) throw naoEncontrado('Fornecedor');
    let movimentoId: string | null = null;
    if (d.origem === 'caixa') {
      const turno = await trx.selectFrom('turno_caixa').select('id').where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
      if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para pagar em dinheiro', 409);
      movimentoId = (
        await trx
          .insertInto('movimento_caixa')
          .values({ turno_id: turno.id, tipo: 'despesa', valor_centavos: -d.valor, descricao: `${d.descricao}, ${f.nome}`, categoria: d.categoria, autor_id: ator.id, ocorrido_em: instante })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    }
    const { id } = await trx
      .insertInto('conta_pagar')
      .values({ fornecedor: f.nome, descricao: d.descricao, categoria: d.categoria, valor_centavos: d.valor, vencimento: hoje, grupo_id: crypto.randomUUID(), criada_por: ator.id, fornecedor_id: f.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .insertInto('conta_pagar_pagamento')
      .values({ chave: d.chave, conta_pagar_id: id, valor_centavos: d.valor, pago_em: hoje, origem: d.origem, conta_id: d.origem === 'conta' ? existe(d.contaId, 'Conta financeira') : null, movimento_caixa_id: movimentoId, autor_id: ator.id })
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'compra.na_hora', entidade: 'conta_pagar', entidade_id: id, depois: { ...d, valor: reais(d.valor) } });
  });
}
