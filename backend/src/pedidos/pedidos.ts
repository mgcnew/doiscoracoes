import { sql, type Insertable, type Kysely } from 'kysely';
import { z } from 'zod';
import { pode, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { CANAIS, calcularItem } from '../catalogo/catalogo.ts';
import { aplicarDescontoManual, horaLocal, FUSO } from '../catalogo/preco.ts';
import type { Db } from '../db/index.ts';
import type { Canal, Database, EtapaPedido, PedidoItemTable } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';

const texto = z.string().trim().min(1);
const opcional = z.string().trim().min(1).nullish().transform((v) => v ?? null);

const descontoSchema = z
  .object({
    tipo: z.enum(['valor', 'percentual']),
    /** Centavos no desconto em valor; centésimos de ponto no percentual (1000 = 10%). */
    valor: z.number().int().positive(),
    motivo: texto,
  })
  .refine((d) => d.tipo !== 'percentual' || d.valor <= 10_000, { message: 'Percentual até 100%', path: ['valor'] });

const itemSchema = z.object({
  quantidade: z.number().int().min(1).max(99),
  sabores: z.array(z.uuid()).min(1).max(2),
  tamanhoId: z.uuid().nullish(),
  complementos: z.array(z.uuid()).max(10).default([]),
  observacao: opcional,
  desconto: descontoSchema.nullish(),
});

export const novoPedidoSchema = z
  .object({
    canal: z.enum(CANAIS),
    mesa: z.number().int().positive().nullish(),
    clienteNome: opcional,
    clienteTelefone: opcional,
    endereco: opcional,
    taxaEntregaCentavos: z.number().int().min(0).nullish(),
    observacao: opcional,
    itens: z.array(itemSchema).min(1).max(60),
  })
  .refine((p) => (p.canal === 'salao') === (p.mesa != null), { message: 'Pedido do salão tem mesa; os outros não', path: ['mesa'] })
  .refine((p) => p.canal !== 'delivery' || (p.clienteNome && p.endereco), { message: 'Delivery precisa do nome do cliente e do endereço', path: ['endereco'] })
  .refine((p) => p.canal === 'delivery' || !p.taxaEntregaCentavos, { message: 'Só delivery tem taxa de entrega', path: ['taxaEntregaCentavos'] });
export type NovoPedido = z.input<typeof novoPedidoSchema>;

// ── Leitura ────────────────────────────────────────────────────────────────

export interface ItemDoPedido {
  id: string;
  quantidade: number;
  descricao: string;
  unitario: number;
  desconto: number;
  descontoMotivo: string | null;
  observacao: string | null;
  total: number;
}

export interface PedidoDetalhe {
  id: string;
  numero: number;
  canal: Canal;
  origem: 'equipe' | 'cardapio';
  etapa: EtapaPedido;
  mesa: number | null;
  comandaId: string | null;
  clienteNome: string | null;
  clienteTelefone: string | null;
  endereco: string | null;
  observacao: string | null;
  taxaEntrega: number;
  taxaEntregaManual: boolean;
  subtotal: number;
  total: number;
  entregador: { id: string; nome: string } | null;
  criadoPor: string | null;
  motivoRecusa: string | null;
  criadoEm: Date;
  preparoEm: Date | null;
  prontoEm: Date | null;
  saiuEm: Date | null;
  encerradoEm: Date | null;
  itens: ItemDoPedido[];
  eventos: Array<{ em: Date; evento: string; autor: string | null }>;
}

const ATIVAS: EtapaPedido[] = ['aguardando', 'preparo', 'pronto', 'entrega'];

async function detalhar(db: Kysely<Database>, filtro: (q: ReturnType<typeof base>) => ReturnType<typeof base>): Promise<PedidoDetalhe[]> {
  const pedidos = await filtro(base(db)).orderBy('pedido.numero').execute();
  if (pedidos.length === 0) return [];
  const ids = pedidos.map((p) => p.id);
  const [itens, eventos] = await Promise.all([
    db.selectFrom('pedido_item').selectAll().where('pedido_id', 'in', ids).orderBy('ordem').execute(),
    db
      .selectFrom('pedido_evento')
      .leftJoin('pessoa', 'pessoa.id', 'pedido_evento.autor_id')
      .select(['pedido_evento.pedido_id', 'pedido_evento.ocorrido_em', 'pedido_evento.evento', 'pessoa.nome as autor'])
      .where('pedido_id', 'in', ids)
      .orderBy('pedido_evento.id')
      .execute(),
  ]);
  return pedidos.map((p) => {
    const meus = itens
      .filter((i) => i.pedido_id === p.id)
      .map((i) => ({
        id: i.id,
        quantidade: i.quantidade,
        descricao: i.descricao,
        unitario: i.unitario_centavos,
        desconto: i.desconto_centavos,
        descontoMotivo: i.desconto_motivo,
        observacao: i.observacao,
        total: i.quantidade * (i.unitario_centavos - i.desconto_centavos),
      }));
    const subtotal = meus.reduce((t, i) => t + i.total, 0);
    return {
      id: p.id,
      numero: p.numero,
      canal: p.canal,
      origem: p.origem,
      etapa: p.etapa,
      mesa: p.mesa,
      comandaId: p.comanda_id,
      clienteNome: p.cliente_nome,
      clienteTelefone: p.cliente_telefone,
      endereco: p.endereco,
      observacao: p.observacao,
      taxaEntrega: p.taxa_entrega_centavos,
      taxaEntregaManual: p.taxa_entrega_manual,
      subtotal,
      total: subtotal + p.taxa_entrega_centavos,
      entregador: p.entregador_id && p.entregador_nome ? { id: p.entregador_id, nome: p.entregador_nome } : null,
      criadoPor: p.criado_por_nome,
      motivoRecusa: p.motivo_recusa,
      criadoEm: p.criado_em,
      preparoEm: p.preparo_em,
      prontoEm: p.pronto_em,
      saiuEm: p.saiu_em,
      encerradoEm: p.encerrado_em,
      itens: meus,
      eventos: eventos.filter((e) => e.pedido_id === p.id).map((e) => ({ em: e.ocorrido_em, evento: e.evento, autor: e.autor })),
    };
  });
}

function base(db: Kysely<Database>) {
  return db
    .selectFrom('pedido')
    .leftJoin('pessoa as entregador', 'entregador.id', 'pedido.entregador_id')
    .leftJoin('pessoa as criador', 'criador.id', 'pedido.criado_por')
    .leftJoin('comanda', 'comanda.id', 'pedido.comanda_id')
    .selectAll('pedido')
    .select(['entregador.nome as entregador_nome', 'criador.nome as criado_por_nome']);
}

export async function buscarPedido(db: Kysely<Database>, id: string): Promise<PedidoDetalhe> {
  const [p] = await detalhar(db, (q) => q.where('pedido.id', '=', id));
  if (!p) throw naoEncontrado('Pedido');
  return p;
}

/**
 * Pedidos em andamento, mais os já servidos de comandas abertas (a mesa ainda está na conta).
 * É o que o Quadro, a Cozinha e as Mesas mostram.
 */
export async function pedidosEmAndamento(db: Kysely<Database>): Promise<PedidoDetalhe[]> {
  return detalhar(db, (q) => q.where((eb) => eb.or([eb('pedido.etapa', 'in', ATIVAS), eb.and([eb('comanda.id', 'is not', null), eb('comanda.fechada_em', 'is', null)])])));
}

/** Pedidos encerrados ou recusados no dia de hoje (fuso de São Paulo). */
export async function historicoDoDia(db: Kysely<Database>, instante = new Date()): Promise<PedidoDetalhe[]> {
  const { data } = horaLocal(instante);
  return detalhar(db, (q) =>
    q.where(sql<boolean>`(pedido.criado_em at time zone ${FUSO})::date = ${data}::date`).where('pedido.etapa', 'in', ['concluido', 'recusado']),
  );
}

export async function parametro<T>(db: Kysely<Database>, chave: string, padrao: T): Promise<T> {
  const r = await db.selectFrom('parametro').select('valor').where('chave', '=', chave).executeTakeFirst();
  return r ? (r.valor as T) : padrao;
}

/** Mapa do salão: a ocupação vem das comandas abertas (D-08, D-10). */
export async function mesas(db: Kysely<Database>) {
  const quantidade = await parametro(db, 'mesas_quantidade', 12);
  const abertas = await db.selectFrom('comanda').select(['id', 'mesa', 'aberta_em']).where('fechada_em', 'is', null).execute();
  const pedidos = abertas.length ? await detalhar(db, (q) => q.where('pedido.comanda_id', 'in', abertas.map((c) => c.id)).where('pedido.etapa', '!=', 'recusado')) : [];
  return Array.from({ length: quantidade }, (_, i) => {
    const n = i + 1;
    const c = abertas.find((x) => x.mesa === n);
    if (!c) return { mesa: n, comandaId: null, abertaEm: null, total: 0, pedidos: [] as number[] };
    const daMesa = pedidos.filter((p) => p.comandaId === c.id);
    return { mesa: n, comandaId: c.id, abertaEm: c.aberta_em, total: daMesa.reduce((t, p) => t + p.total, 0), pedidos: daMesa.map((p) => p.numero) };
  });
}

// ── Criação ────────────────────────────────────────────────────────────────

/**
 * Cria um pedido da equipe (salão, balcão, retirada, delivery). Tudo é validado e o preço
 * calculado pelo catálogo **antes** de tirar o número: envio inválido não consome número
 * (C-Q10, critério 25). Pedido da equipe entra direto em preparo.
 */
export async function criarPedido(db: Db, ator: Ator, entrada: NovoPedido, instante = new Date()): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_criar')) throw semPermissao();
  const d = novoPedidoSchema.parse(entrada);
  if (d.mesa != null) {
    const quantidade = await parametro(db, 'mesas_quantidade', 12);
    if (d.mesa > quantidade) throw new ErroDeRegra('mesa_invalida', `O salão tem ${quantidade} mesas`);
  }
  const temDesconto = d.itens.some((i) => i.desconto);
  if (temDesconto && !pode(ator, 'ped_desc')) throw semPermissao('Você não tem permissão para dar desconto');

  const itens: Array<Omit<Insertable<PedidoItemTable>, 'pedido_id'>> = [];
  for (const [ordem, i] of d.itens.entries()) {
    const c = await calcularItem(db, { canal: d.canal, sabores: i.sabores, tamanhoId: i.tamanhoId, complementos: i.complementos }, instante);
    const final = i.desconto
      ? aplicarDescontoManual(c.unitario, i.desconto.tipo === 'valor' ? { tipo: 'valor', centavos: i.desconto.valor } : { tipo: 'percentual', centesimos: i.desconto.valor })
      : c.unitario;
    itens.push({
      ordem,
      quantidade: i.quantidade,
      descricao: c.descricao,
      variacoes: c.variacoes,
      complementos: i.complementos,
      unitario_centavos: c.unitario,
      promocoes: JSON.stringify(c.sabores.flatMap((s) => (s.promocao ? [s.promocao] : []))),
      desconto_centavos: c.unitario - final,
      desconto_motivo: i.desconto?.motivo ?? null,
      desconto_por: i.desconto ? ator.id : null,
      observacao: i.observacao,
    });
  }

  const id = await db.transaction().execute(async (trx) => {
    const { valor: numero } = await trx
      .updateTable('contador')
      .set((eb) => ({ valor: eb('valor', '+', 1) }))
      .where('nome', '=', 'pedido')
      .returning('valor')
      .executeTakeFirstOrThrow();

    let comandaId: string | null = null;
    if (d.mesa != null) {
      await trx.insertInto('comanda').values({ mesa: d.mesa, aberta_por: ator.id }).onConflict((oc) => oc.column('mesa').where('fechada_em', 'is', null).doNothing()).execute();
      comandaId = (await trx.selectFrom('comanda').select('id').where('mesa', '=', d.mesa).where('fechada_em', 'is', null).executeTakeFirstOrThrow()).id;
    }

    const { id } = await trx
      .insertInto('pedido')
      .values({
        numero,
        canal: d.canal,
        comanda_id: comandaId,
        mesa: d.mesa ?? null,
        cliente_nome: d.clienteNome,
        cliente_telefone: d.clienteTelefone,
        endereco: d.endereco,
        taxa_entrega_centavos: d.taxaEntregaCentavos ?? 0,
        taxa_entrega_manual: d.canal === 'delivery',
        observacao: d.observacao,
        etapa: 'preparo',
        criado_por: ator.id,
        preparo_em: instante,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx.insertInto('pedido_item').values(itens.map((i) => ({ ...i, pedido_id: id }))).execute();
    await trx.insertInto('pedido_evento').values({ pedido_id: id, autor_id: ator.id, evento: 'Recebido e enviado para preparo' }).execute();
    if (d.canal === 'delivery') {
      await trx.insertInto('pedido_evento').values({ pedido_id: id, autor_id: ator.id, evento: 'Taxa de entrega informada pela equipe' }).execute();
    }
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pedido.criar', entidade: 'pedido', entidade_id: id, depois: { numero, ...d } });
    return id;
  });
  return buscarPedido(db, id);
}

// ── Etapas ─────────────────────────────────────────────────────────────────

type Transicao = { de: EtapaPedido; para: EtapaPedido; evento: string; canais?: Canal[] };

/**
 * Caminhos permitidos. Voltar uma etapa existe para o "Desfazer" do Quadro e da Cozinha;
 * fica na linha do tempo como evento próprio, sem apagar o anterior (invariante 9).
 */
const TRANSICOES: Transicao[] = [
  { de: 'aguardando', para: 'preparo', evento: 'Confirmado e enviado para preparo' },
  { de: 'preparo', para: 'pronto', evento: 'Pronto' },
  { de: 'pronto', para: 'preparo', evento: 'Voltou para preparo' },
  { de: 'pronto', para: 'entrega', evento: 'Saiu para entrega', canais: ['delivery'] },
  { de: 'entrega', para: 'pronto', evento: 'Voltou da rua sem entregar', canais: ['delivery'] },
  { de: 'pronto', para: 'concluido', evento: 'Entregue ao cliente', canais: ['salao', 'balcao', 'retirada'] },
  { de: 'entrega', para: 'concluido', evento: 'Entregue', canais: ['delivery'] },
  { de: 'concluido', para: 'pronto', evento: 'Reaberto: voltou para pronto', canais: ['salao', 'balcao', 'retirada'] },
];

const COLUNA: Partial<Record<EtapaPedido, 'preparo_em' | 'pronto_em' | 'saiu_em' | 'encerrado_em'>> = {
  preparo: 'preparo_em',
  pronto: 'pronto_em',
  entrega: 'saiu_em',
  concluido: 'encerrado_em',
};

export async function mudarEtapa(
  db: Db,
  ator: Ator,
  pedidoId: string,
  para: EtapaPedido,
  opcoes: { entregadorId?: string | null } = {},
  instante = new Date(),
): Promise<PedidoDetalhe> {
  await db.transaction().execute(async (trx) => {
    const p = await trx.selectFrom('pedido').selectAll().where('id', '=', pedidoId).forUpdate().executeTakeFirst();
    if (!p) throw naoEncontrado('Pedido');
    const t = TRANSICOES.find((x) => x.de === p.etapa && x.para === para && (!x.canais || x.canais.includes(p.canal)));
    if (!t) throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} não pode ir de "${p.etapa}" para "${para}"`, 409);

    // Cozinha marca pronto e volta para preparo (D-05); o entregador conclui a própria entrega.
    const cozinha = (p.etapa === 'preparo' && para === 'pronto') || (p.etapa === 'pronto' && para === 'preparo');
    const proprioEntregador = p.etapa === 'entrega' && para === 'concluido' && p.entregador_id === ator.id;
    if (!(pode(ator, 'ped_criar') || (cozinha && pode(ator, 'coz_preparo')) || proprioEntregador)) throw semPermissao();

    let entregador: string | null = p.entregador_id;
    let evento = t.evento;
    if (para === 'entrega') {
      // C-07: entregador escolhido por quem despacha.
      if (!opcoes.entregadorId) throw new ErroDeRegra('entregador_obrigatorio', 'Escolha o entregador');
      const e = await trx
        .selectFrom('pessoa')
        .select(['id', 'nome'])
        .where('id', '=', opcoes.entregadorId)
        .where('perfil', '=', 'entregador')
        .where('ativo', '=', true)
        .executeTakeFirst();
      if (!e) throw new ErroDeRegra('entregador_invalido', 'Entregador não encontrado ou desativado');
      entregador = e.id;
      evento = `Saiu com ${e.nome}`;
    }
    if (p.etapa === 'entrega' && para === 'pronto') entregador = null;

    const coluna = COLUNA[para];
    await trx
      .updateTable('pedido')
      .set({ etapa: para, entregador_id: entregador, ...(coluna && { [coluna]: instante }) })
      .where('id', '=', pedidoId)
      .execute();
    await trx.insertInto('pedido_evento').values({ pedido_id: pedidoId, autor_id: ator.id, evento }).execute();
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'pedido.etapa',
      entidade: 'pedido',
      entidade_id: pedidoId,
      antes: { etapa: p.etapa, entregador: p.entregador_id },
      depois: { etapa: para, entregador },
    });
  });
  return buscarPedido(db, pedidoId);
}

/** Recusar um pedido que aguarda confirmação. O número fica com ele (C-Q10). */
export async function recusarPedido(db: Db, ator: Ator, pedidoId: string, motivo: string): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_cancel')) throw semPermissao('Você não tem permissão para recusar pedidos');
  const m = texto.parse(motivo);
  await db.transaction().execute(async (trx) => {
    const p = await trx.selectFrom('pedido').select(['etapa', 'numero']).where('id', '=', pedidoId).forUpdate().executeTakeFirst();
    if (!p) throw naoEncontrado('Pedido');
    if (p.etapa !== 'aguardando') throw new ErroDeRegra('etapa_invalida', `Só pedido aguardando confirmação pode ser recusado; o #${p.numero} já foi aceito`, 409);
    await trx.updateTable('pedido').set({ etapa: 'recusado', motivo_recusa: m, encerrado_em: new Date() }).where('id', '=', pedidoId).execute();
    await trx.insertInto('pedido_evento').values({ pedido_id: pedidoId, autor_id: ator.id, evento: `Recusado: ${m}` }).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pedido.recusar', entidade: 'pedido', entidade_id: pedidoId, motivo: m, antes: { etapa: p.etapa }, depois: { etapa: 'recusado' } });
  });
  return buscarPedido(db, pedidoId);
}
