import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';
import { normalizarTelefone, soDigitos } from '../pedidos/pedidos.ts';

const opcional = z.string().trim().nullish().transform((v) => v || null);

/** Quem atende (cria pedidos ou opera o caixa) consulta e cadastra clientes. */
function exigirAtendimento(ator: Ator) {
  if (!(pode(ator, 'ped_criar') || pode(ator, 'cx_proprio'))) throw semPermissao();
}

export interface Cliente {
  id: string;
  nome: string;
  telefone: string | null;
  cpf: string | null;
  observacoes: string | null;
  preferencias: string[];
  /** Só com "Ver restrições completas de clientes". */
  restricao: string | null;
  restricaoCurta: string | null;
  limiteCredito: number | null;
  restricaoCredito: boolean;
  /** CLI-003: bloqueado para pedidos novos. */
  bloqueio: { em: Date; motivo: string } | null;
  criadoEm: Date;
  enderecos: Array<{ id: string; rotulo: string; endereco: string; preferido: boolean }>;
  pedidos: number;
  fiadoEmAberto: number;
  historico: Array<{ numero: number; em: Date; canal: string; total: number; itens: string }>;
}

/** Uma página da lista (50 por vez), dizendo se há mais: a tela mostra "Carregar mais". */
export async function paginaDeClientes(db: Kysely<Database>, ator: Ator, busca: string | undefined, offset: number, limite: number) {
  // Um a mais que o pedido só para saber se existe a próxima página.
  const clientes = await listarClientes(db, ator, busca, { offset, limite: limite + 1 });
  return { clientes: clientes.slice(0, limite), temMais: clientes.length > limite };
}

export async function listarClientes(db: Kysely<Database>, ator: Ator, busca?: string, pagina: { offset?: number; limite?: number } = {}): Promise<Cliente[]> {
  exigirAtendimento(ator);
  let q = db
    .selectFrom('cliente')
    .selectAll()
    .where('ativo', '=', true)
    .orderBy('nome')
    .orderBy('id')
    .offset(pagina.offset ?? 0)
    .limit(pagina.limite ?? 200);
  const b = busca?.trim();
  if (b) {
    const dig = soDigitos(b);
    q = q.where((eb) => eb.or([eb(sql`lower(nome)`, 'like', `%${b.toLowerCase()}%`), ...(dig && dig.length >= 4 ? [eb('telefone', 'like', `%${dig}%`)] : [])]));
  }
  const clientes = await q.execute();
  if (!clientes.length) return [];
  const ids = clientes.map((c) => c.id);
  const [enderecos, pedidos, fiado] = await Promise.all([
    db.selectFrom('cliente_endereco').selectAll().where('cliente_id', 'in', ids).where('ativo', '=', true).orderBy('preferido', 'desc').execute(),
    db
      .selectFrom('pedido as p')
      .leftJoin('pedido_item as i', 'i.pedido_id', 'p.id')
      .select([
        'p.cliente_id',
        'p.numero',
        'p.criado_em',
        'p.canal',
        'p.taxa_entrega_centavos',
        'p.taxa_nova_tentativa_centavos',
        sql<number>`coalesce(sum((i.quantidade - i.quantidade_cancelada) * (i.unitario_centavos - i.desconto_centavos)), 0)::int`.as('produtos'),
        sql<string>`string_agg(i.quantidade || 'x ' || i.descricao, ', ' order by i.ordem)`.as('itens'),
      ])
      .where('p.cliente_id', 'in', ids)
      .where('p.etapa', 'not in', ['recusado', 'cancelado'])
      .groupBy('p.id')
      .orderBy('p.criado_em', 'desc')
      .execute(),
    saldoDeFiado(db, ids),
  ]);
  const veRestricao = pode(ator, 'cl_restr');
  return clientes.map((c) => {
    const meus = pedidos.filter((p) => p.cliente_id === c.id);
    return {
      id: c.id,
      nome: c.nome,
      telefone: c.telefone,
      cpf: veRestricao ? c.cpf : null,
      observacoes: c.observacoes,
      preferencias: c.preferencias,
      restricao: veRestricao ? c.restricao : null,
      restricaoCurta: c.restricao_curta,
      limiteCredito: c.limite_credito_centavos,
      restricaoCredito: c.restricao_credito,
      bloqueio: c.bloqueado_em ? { em: c.bloqueado_em, motivo: c.bloqueio_motivo ?? '' } : null,
      criadoEm: c.criado_em,
      enderecos: enderecos.filter((e) => e.cliente_id === c.id).map((e) => ({ id: e.id, rotulo: e.rotulo, endereco: e.endereco, preferido: e.preferido })),
      pedidos: meus.length,
      fiadoEmAberto: fiado.get(c.id) ?? 0,
      historico: meus.slice(0, 10).map((p) => ({ numero: p.numero, em: p.criado_em, canal: p.canal, total: p.produtos + p.taxa_entrega_centavos + p.taxa_nova_tentativa_centavos, itens: p.itens ?? '' })),
    };
  });
}

/** Fiado em aberto por cliente: o que foi para conta a receber menos o já recebido. */
export async function saldoDeFiado(db: Kysely<Database>, ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const r = await db
    .selectFrom('conta_receber as c')
    .leftJoin('conta_receber_recebimento as r', 'r.conta_receber_id', 'c.id')
    .select(['c.cliente_id', 'c.id', 'c.valor_centavos', sql<number>`coalesce(sum(r.valor_centavos), 0)::int`.as('recebido')])
    .where('c.cliente_id', 'in', ids)
    .groupBy('c.id')
    .execute();
  const m = new Map<string, number>();
  for (const x of r) if (x.cliente_id) m.set(x.cliente_id, (m.get(x.cliente_id) ?? 0) + x.valor_centavos - x.recebido);
  return m;
}

export const clienteSchema = z.object({
  nome: z.string().trim().min(1),
  telefone: z
    .string()
    .nullish()
    .transform((v) => normalizarTelefone(v))
    .refine((v) => !v || v.length >= 10, 'Telefone com DDD'),
  cpf: z
    .string()
    .nullish()
    .transform((v) => soDigitos(v))
    .refine((v) => !v || v.length === 11, 'CPF tem 11 números'),
  observacoes: opcional,
  preferencias: z.array(z.string().trim().min(1)).max(20).default([]),
  restricao: opcional,
  restricaoCurta: opcional,
  endereco: z.object({ rotulo: z.string().trim().min(1).default('Casa'), endereco: z.string().trim().min(1) }).nullish(),
  /** FIN-032: telefone de outro cliente só gera aviso; confirmou que é outra pessoa. */
  confirmarTelefone: z.boolean().default(false),
});

export async function cadastrarCliente(db: Db, ator: Ator, entrada: z.input<typeof clienteSchema>): Promise<{ id: string }> {
  exigirAtendimento(ator);
  const d = clienteSchema.parse(entrada);
  if ((d.restricao || d.cpf) && !pode(ator, 'cl_restr')) throw semPermissao('Só quem vê as restrições completas informa restrição e CPF');
  return db.transaction().execute(async (trx) => {
    if (d.cpf && (await trx.selectFrom('cliente').select('id').where('cpf', '=', d.cpf).executeTakeFirst())) throw new ErroDeRegra('cpf_repetido', 'Já há um cliente com este CPF', 409);
    if (d.telefone && !d.confirmarTelefone) {
      const outro = await trx.selectFrom('cliente').select('nome').where('telefone', '=', d.telefone).where('ativo', '=', true).executeTakeFirst();
      if (outro) throw new ErroDeRegra('telefone_repetido', `Este telefone já é de ${outro.nome}. É outra pessoa?`, 409);
    }
    const { id } = await trx
      .insertInto('cliente')
      .values({ nome: d.nome, telefone: d.telefone, cpf: d.cpf, observacoes: d.observacoes, preferencias: d.preferencias, restricao: d.restricao, restricao_curta: d.restricaoCurta, criado_por: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    if (d.endereco) await trx.insertInto('cliente_endereco').values({ cliente_id: id, rotulo: d.endereco.rotulo, endereco: d.endereco.endereco, preferido: true }).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'cliente.criar', entidade: 'cliente', entidade_id: id, depois: { ...d, cpf: d.cpf ? '***' : null } });
    return { id };
  });
}

export const creditoSchema = z.object({ limite: z.number().int().min(0).nullable(), restricaoCredito: z.boolean() });

/** C-Q06, C-Q15, CLI-001: limite do fiado e restrição de crédito; proprietários e quem vê as restrições completas. */
export async function definirCredito(db: Db, ator: Ator, clienteId: string, entrada: z.input<typeof creditoSchema>): Promise<void> {
  if (!temAcessoTotal(ator.perfil) && !pode(ator, 'cl_restr')) throw semPermissao('Você não tem permissão para mudar o crédito do cliente');
  const d = creditoSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('cliente').select(['limite_credito_centavos', 'restricao_credito']).where('id', '=', clienteId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Cliente');
    await trx.updateTable('cliente').set({ limite_credito_centavos: d.limite, restricao_credito: d.restricaoCredito }).where('id', '=', clienteId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'cliente.credito', entidade: 'cliente', entidade_id: clienteId, antes, depois: d });
  });
}

/**
 * CLI-003: só os proprietários bloqueiam (com motivo) e desbloqueiam. O bloqueio vale para pedidos
 * novos; o que está em andamento e o fiado em aberto continuam.
 */
export async function bloquearCliente(db: Db, ator: Ator, clienteId: string, motivo: string | null): Promise<void> {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários bloqueiam ou desbloqueiam um cliente');
  const m = motivo === null ? null : z.string().trim().min(1, 'Informe o motivo do bloqueio').max(300).parse(motivo);
  await db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('cliente').select(['bloqueado_em', 'bloqueio_motivo']).where('id', '=', clienteId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Cliente');
    await trx
      .updateTable('cliente')
      .set(m ? { bloqueado_em: new Date(), bloqueado_por: ator.id, bloqueio_motivo: m } : { bloqueado_em: null, bloqueado_por: null, bloqueio_motivo: null })
      .where('id', '=', clienteId)
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: m ? 'cliente.bloquear' : 'cliente.desbloquear', entidade: 'cliente', entidade_id: clienteId, motivo: m, antes, depois: { bloqueado: !!m } });
  });
}

// As preferências não ganham o padrão do cadastro: sem elas na alteração, ficam como estão.
export const alteracaoClienteSchema = clienteSchema
  .omit({ endereco: true })
  .partial()
  .extend({ preferencias: z.array(z.string().trim().min(1)).max(20).optional(), confirmarTelefone: z.boolean().default(false) });

/** CLI-001: corrigir o cadastro. CPF e restrição, só quem vê as restrições completas (como no cadastro). */
export async function alterarCliente(db: Db, ator: Ator, clienteId: string, entrada: unknown): Promise<void> {
  exigirAtendimento(ator);
  const d = alteracaoClienteSchema.parse(entrada);
  if ((d.restricao !== undefined || d.restricaoCurta !== undefined || d.cpf !== undefined) && !pode(ator, 'cl_restr')) throw semPermissao('Só quem vê as restrições completas muda restrição e CPF');
  await db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('cliente').selectAll().where('id', '=', clienteId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Cliente');
    if (d.cpf && (await trx.selectFrom('cliente').select('id').where('cpf', '=', d.cpf).where('id', '!=', clienteId).executeTakeFirst())) throw new ErroDeRegra('cpf_repetido', 'Já há um cliente com este CPF', 409);
    if (d.telefone && d.telefone !== antes.telefone && !d.confirmarTelefone) {
      const outro = await trx.selectFrom('cliente').select('nome').where('telefone', '=', d.telefone).where('ativo', '=', true).where('id', '!=', clienteId).executeTakeFirst();
      if (outro) throw new ErroDeRegra('telefone_repetido', `Este telefone já é de ${outro.nome}. É outra pessoa?`, 409);
    }
    const { confirmarTelefone, restricaoCurta, ...resto } = d;
    void confirmarTelefone;
    await trx
      .updateTable('cliente')
      .set({ ...resto, ...(restricaoCurta !== undefined && { restricao_curta: restricaoCurta }) })
      .where('id', '=', clienteId)
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'cliente.alterar', entidade: 'cliente', entidade_id: clienteId, antes: { ...antes, cpf: antes.cpf ? '***' : null }, depois: { ...d, cpf: d.cpf ? '***' : d.cpf } });
  });
}

/** Novo pedido (CLI-001): o cliente com este telefone, com endereços e fiado, ou nada. */
export async function clienteDoTelefone(db: Kysely<Database>, ator: Ator, telefone: string): Promise<Cliente | null> {
  const t = normalizarTelefone(telefone);
  if (!t || t.length < 10) return null;
  const achados = await listarClientes(db, ator, t, { limite: 5 });
  return achados.find((c) => c.telefone === t) ?? null;
}

const enderecoDoClienteSchema = z.object({ rotulo: z.string().trim().min(1).max(40), endereco: z.string().trim().min(1).max(300), preferido: z.boolean().default(false) });

/** CLI-005: corrigir um endereço salvo (nome, endereço, preferido); vale para os próximos pedidos. */
export async function alterarEnderecoDoCliente(db: Db, ator: Ator, clienteId: string, enderecoId: string, entrada: unknown): Promise<void> {
  exigirAtendimento(ator);
  const d = enderecoDoClienteSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('cliente_endereco').selectAll().where('id', '=', enderecoId).where('cliente_id', '=', clienteId).where('ativo', '=', true).executeTakeFirst();
    if (!antes) throw naoEncontrado('Endereço');
    if (d.preferido) await trx.updateTable('cliente_endereco').set({ preferido: false }).where('cliente_id', '=', clienteId).execute();
    await trx.updateTable('cliente_endereco').set(d).where('id', '=', enderecoId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'cliente.alterar_endereco', entidade: 'cliente', entidade_id: clienteId, antes: { rotulo: antes.rotulo, endereco: antes.endereco }, depois: d });
  });
}

/** CLI-005: tirar um endereço antigo do cadastro (fica guardado, inativo, para o histórico). */
export async function removerEnderecoDoCliente(db: Db, ator: Ator, clienteId: string, enderecoId: string): Promise<void> {
  exigirAtendimento(ator);
  await db.transaction().execute(async (trx) => {
    const r = await trx.updateTable('cliente_endereco').set({ ativo: false, preferido: false }).where('id', '=', enderecoId).where('cliente_id', '=', clienteId).where('ativo', '=', true).executeTakeFirst();
    if (!Number(r.numUpdatedRows)) throw naoEncontrado('Endereço');
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'cliente.remover_endereco', entidade: 'cliente', entidade_id: clienteId, antes: { endereco: enderecoId } });
  });
}

export async function adicionarEndereco(db: Db, ator: Ator, clienteId: string, entrada: { rotulo: string; endereco: string; preferido?: boolean }): Promise<void> {
  exigirAtendimento(ator);
  const d = z.object({ rotulo: z.string().trim().min(1), endereco: z.string().trim().min(1), preferido: z.boolean().default(false) }).parse(entrada);
  await db.transaction().execute(async (trx) => {
    if (!(await trx.selectFrom('cliente').select('id').where('id', '=', clienteId).executeTakeFirst())) throw naoEncontrado('Cliente');
    if (d.preferido) await trx.updateTable('cliente_endereco').set({ preferido: false }).where('cliente_id', '=', clienteId).execute();
    await trx.insertInto('cliente_endereco').values({ cliente_id: clienteId, ...d }).execute();
  });
}
