import { z } from 'zod';
import { apagarFoto, guardarFoto, urlDaFoto } from '../arquivos/fotos.ts';
import { itemDoProduto } from '../estoque/itens.ts';
import { sql, type Kysely } from 'kysely';
import { pode, type Ator, type Permissao } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Canal, Database } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';
import { horaLocal, melhorPreco, precoItem, situacao, type Contexto, type PrecoEfetivo, type PrecoItem, type Promocao } from './preco.ts';

export const CANAIS = ['salao', 'balcao', 'retirada', 'delivery'] as const satisfies readonly Canal[];

/** CAT-001: "pizza" e "tamanhos" têm preço por tamanho; só a pizza tem meio a meio. */
export const TIPOS_PRODUTO = ['pizza', 'tamanhos', 'item', 'peso'] as const;
export type TipoProduto = (typeof TIPOS_PRODUTO)[number];
export const porTamanho = (tipo: TipoProduto) => tipo === 'pizza' || tipo === 'tamanhos';

const texto = z.string().trim().min(1);
const opcional = z.string().trim().min(1).nullish().transform((v) => v ?? null);
const centavos = z.number().int().min(0);
const id = z.uuid();

function exigir(ator: Ator, p: Permissao): void {
  if (!pode(ator, p)) throw semPermissao();
}

// ── Leitura ────────────────────────────────────────────────────────────────

export async function carregarPromocoes(db: Kysely<Database>): Promise<Promocao[]> {
  const promos = await db.selectFrom('promocao').selectAll().orderBy('criado_em').execute();
  const alvos = await db.selectFrom('promocao_alvo').selectAll().execute();
  return promos.map((p) => ({
    id: p.id,
    nome: p.nome,
    tipo: p.tipo,
    valor: p.valor,
    inicio: p.inicio,
    fim: p.fim,
    diasSemana: p.dias_semana,
    horaInicio: p.hora_inicio,
    horaFim: p.hora_fim,
    canais: p.canais,
    estado: p.estado,
    alvos: alvos.filter((a) => a.promocao_id === p.id).map((a) => ({ produtoId: a.produto_id, variacaoId: a.variacao_id })),
    descricao: p.descricao,
    imagem: urlDaFoto(p.imagem),
    link: p.link_tipo ? { tipo: p.link_tipo, id: p.link_id } : null,
  }));
}

export interface ProdutoCatalogo {
  id: string;
  /** CAR-006: número no cardápio, ou null. */
  numero: number | null;
  nome: string;
  descricao: string | null;
  tipo: TipoProduto;
  disponivel: boolean;
  controlaEstoque: boolean;
  /** PED-005: aparece na tela da cozinha e na comanda. */
  vaiCozinha: boolean;
  /** C-12: item de estoque que a venda baixa e quantas unidades (milésimos) por unidade vendida. */
  estoqueItemId: string | null;
  estoqueQuantidade: number;
  turnos: string[];
  diasVenda: number[];
  foraDoDia: boolean;
  /** FOT-001: endereço da foto na API, ou null. */
  foto: string | null;
  variacoes: Array<{ canaisVenda: (Canal | 'cardapio')[]; id: string; sabor: string; disponivel: boolean; tamanho: { id: string; nome: string; fatias: number | null } | null } & PrecoEfetivo>;
}

export interface ComplementoCatalogo {
  id: string;
  tipo: 'borda' | 'adicional';
  nome: string;
  disponivel: boolean;
  /** CAR-006: já vem marcada no pedido. */
  padrao: boolean;
  /** Preço por tamanho; `tamanhoId` nulo vale para qualquer tamanho. */
  precos: Array<{ tamanhoId: string | null; centavos: number }>;
  categorias: string[];
}

export interface Catalogo {
  canal: Canal;
  tamanhos: Array<{ id: string; nome: string; fatias: number | null }>;
  /** `tamanhos`: os ids dos tamanhos da categoria, na ordem dos tamanhos (CAT-001). */
  categorias: Array<{ id: string; nome: string; tamanhos: string[]; produtos: ProdutoCatalogo[] }>;
  complementos: ComplementoCatalogo[];
}

/** Catálogo com o preço de agora no canal pedido (D-02): o mesmo para todas as telas. */
export async function montarCatalogo(db: Kysely<Database>, ctx: Contexto): Promise<Catalogo> {
  const { diaSemana } = horaLocal(ctx.instante);
  const [categorias, tamanhos, produtos, variacoes, complementos, cPrecos, cCats, promocoes, cTams] = await Promise.all([
    db.selectFrom('categoria').selectAll().where('ativo', '=', true).orderBy('ordem').orderBy('nome').execute(),
    db.selectFrom('tamanho').selectAll().where('ativo', '=', true).orderBy('ordem').execute(),
    db.selectFrom('produto').selectAll().where('ativo', '=', true).orderBy(sql`numero nulls last`).orderBy('ordem').orderBy('nome').execute(),
    db.selectFrom('variacao').selectAll().where('ativo', '=', true).execute(),
    db.selectFrom('complemento').selectAll().where('ativo', '=', true).orderBy('tipo').orderBy('ordem').orderBy('nome').execute(),
    db.selectFrom('complemento_preco').selectAll().execute(),
    db.selectFrom('complemento_categoria').selectAll().execute(),
    carregarPromocoes(db),
    db.selectFrom('categoria_tamanho').selectAll().execute(),
  ]);
  const tamanhoDe = new Map(tamanhos.map((t) => [t.id, { id: t.id, nome: t.nome, fatias: t.fatias }]));
  const ordemTamanho = new Map(tamanhos.map((t) => [t.id, t.ordem]));

  return {
    canal: ctx.canal,
    tamanhos: [...tamanhoDe.values()],
    categorias: categorias.map((c) => ({
      id: c.id,
      nome: c.nome,
      tamanhos: tamanhos.filter((t) => cTams.some((x) => x.categoria_id === c.id && x.tamanho_id === t.id)).map((t) => t.id),
      produtos: produtos
        .filter((p) => p.categoria_id === c.id)
        .map((p) => ({
          id: p.id,
          numero: p.numero,
          nome: p.nome,
          descricao: p.descricao,
          tipo: p.tipo,
          disponivel: p.disponivel,
          controlaEstoque: p.controla_estoque,
          vaiCozinha: p.vai_cozinha,
          estoqueItemId: p.estoque_item_id,
          estoqueQuantidade: p.estoque_quantidade_mil,
          turnos: p.turnos,
          diasVenda: p.dias_venda,
          foraDoDia: !p.dias_venda.includes(diaSemana),
          foto: urlDaFoto(p.foto),
          variacoes: variacoes
            .filter((v) => v.produto_id === p.id && (v.tamanho_id === null || tamanhoDe.has(v.tamanho_id)))
            .sort((a, b) => (ordemTamanho.get(a.tamanho_id ?? '') ?? 0) - (ordemTamanho.get(b.tamanho_id ?? '') ?? 0))
            .map((v) => ({
              id: v.id,
              canaisVenda: v.canais_venda,
              sabor: v.sabor,
              disponivel: v.disponivel,
              tamanho: v.tamanho_id ? (tamanhoDe.get(v.tamanho_id) ?? null) : null,
              ...melhorPreco({ produtoId: p.id, variacaoId: v.id }, v.preco_centavos, promocoes, ctx),
            })),
        })),
    })),
    complementos: complementos.map((c) => ({
      id: c.id,
      tipo: c.tipo,
      nome: c.nome,
      disponivel: c.disponivel,
      padrao: c.padrao,
      precos: cPrecos.filter((x) => x.complemento_id === c.id).map((x) => ({ tamanhoId: x.tamanho_id, centavos: x.preco_centavos })),
      categorias: cCats.filter((x) => x.complemento_id === c.id).map((x) => x.categoria_id),
    })),
  };
}

export const itemSchema = z.object({
  canal: z.enum(CANAIS),
  /** Um sabor, ou dois no meio a meio. */
  sabores: z.array(id).min(1).max(2),
  /** Obrigatório na pizza; ausente no item de preço único. */
  variacaoId: id.optional(),
  tamanhoId: id.nullish(),
  complementos: z.array(id).max(10).default([]),
});
export type ItemPedido = z.input<typeof itemSchema>;

export interface ItemCalculado extends PrecoItem {
  descricao: string;
  variacoes: string[];
  /** Produto vendido por peso: `unitario` é o preço do quilo. */
  porPeso: boolean;
  /** PED-005: vai para a tela da cozinha e para a comanda. */
  vaiCozinha: boolean;
}

/**
 * Valida e calcula um item como ele entraria no pedido. Produto indisponível não entra
 * em canal nenhum (C-Q11: a venda interna não reativa produto indisponível).
 */
export async function calcularItem(db: Kysely<Database>, entrada: ItemPedido, instante = new Date(), cliente = false): Promise<ItemCalculado> {
  const item = itemSchema.parse(entrada);
  const ctx = { canal: item.canal, instante };
  const tamanhoId = item.tamanhoId ?? null;
  const produtos = await db.selectFrom('produto').selectAll().where('id', 'in', item.sabores).where('ativo', '=', true).execute();
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const { diaSemana } = horaLocal(instante);
  const sabores = item.sabores.map((s) => {
    const p = porId.get(s);
    if (!p) throw naoEncontrado('Produto');
    if (!p.disponivel) throw new ErroDeRegra('indisponivel', `${p.nome} está indisponível`);
    if (!p.dias_venda.includes(diaSemana)) throw new ErroDeRegra('fora_do_dia', `${p.nome} não é vendido hoje. Retire do pedido para continuar.`, 409);
    return p;
  });
  const [primeiro] = sabores;
  if (!primeiro) throw naoEncontrado('Produto');
  if (sabores.length === 2 && sabores.some((s) => s.tipo !== 'pizza')) {
    throw new ErroDeRegra('meio_a_meio_invalido', 'Só pizza pode ser meio a meio');
  }
  if (porTamanho(primeiro.tipo) && !tamanhoId) throw new ErroDeRegra('tamanho_obrigatorio', primeiro.tipo === 'pizza' ? 'Escolha o tamanho da pizza' : `Escolha o tamanho de ${primeiro.nome}`);

  const variacoes = await db
    .selectFrom('variacao')
    .selectAll()
    .where('produto_id', 'in', item.sabores)
    .where('ativo', '=', true)
    .where((eb) => (tamanhoId ? eb('tamanho_id', '=', tamanhoId) : eb('tamanho_id', 'is', null)))
    .execute();
  const lista = sabores.map((s) => {
    const v = variacoes.find((x) => x.produto_id === s.id && (item.variacaoId ? x.id === item.variacaoId : !x.sabor));
    if (v && !v.canais_venda.includes(cliente && item.canal !== 'salao' ? 'cardapio' : item.canal))
      throw new ErroDeRegra('canal_indisponivel', `${s.nome} não está disponível nesta modalidade de pedido.`, 409);
    if (v && !v.disponivel) throw new ErroDeRegra('indisponivel', [s.nome, v.sabor, 'indisponível'].filter(Boolean).join(' '));
    if (!v) throw new ErroDeRegra('sem_preco', `${s.nome} não tem preço neste tamanho`);
    return { produtoId: s.id, variacaoId: v.id, base: v.preco_centavos };
  });

  const complementos = item.complementos.length
    ? await db.selectFrom('complemento').selectAll().where('id', 'in', item.complementos).where('ativo', '=', true).execute()
    : [];
  const precosComplementos = item.complementos.length
    ? await db.selectFrom('complemento_preco').selectAll().where('complemento_id', 'in', item.complementos).execute()
    : [];
  const compat = item.complementos.length
    ? await db.selectFrom('complemento_categoria').selectAll().where('complemento_id', 'in', item.complementos).execute()
    : [];
  const bordas = complementos.filter((c) => c.tipo === 'borda');
  if (bordas.length > 1) throw new ErroDeRegra('borda_repetida', 'Escolha só uma borda');
  const valoresComplementos = item.complementos.map((cid) => {
    const c = complementos.find((x) => x.id === cid);
    if (!c) throw naoEncontrado('Borda ou adicional');
    if (!c.disponivel) throw new ErroDeRegra('indisponivel', `${c.nome} está indisponível`);
    if (!compat.some((x) => x.complemento_id === cid && x.categoria_id === primeiro.categoria_id)) {
      throw new ErroDeRegra('complemento_incompativel', `${c.nome} não combina com ${primeiro.nome}`);
    }
    const preco =
      precosComplementos.find((x) => x.complemento_id === cid && x.tamanho_id === tamanhoId) ??
      precosComplementos.find((x) => x.complemento_id === cid && x.tamanho_id === null);
    if (!preco) throw new ErroDeRegra('sem_preco', `${c.nome} não tem preço neste tamanho`);
    const nome = c.tipo === 'borda' && !/^(?:sem )?borda\b/i.test(c.nome) ? 'Borda de ' + c.nome : c.nome;
    return { nome, tipo: c.tipo, centavos: preco.preco_centavos };
  });

  const calculado = precoItem(lista, valoresComplementos.map((c) => c.centavos), await carregarPromocoes(db), ctx);
  const tamanho = tamanhoId ? (await db.selectFrom('tamanho').select('nome').where('id', '=', tamanhoId).executeTakeFirst())?.nome : null;
  const sabor = variacoes.find((v) => v.id === item.variacaoId)?.sabor;
  const nomes = sabores.length === 2 ? `meio ${nomeComNumero(sabores[0])} e meio ${nomeComNumero(sabores[1])}` : [nomeComNumero(primeiro), sabor].filter(Boolean).join(' ');
  const extras = [
    ...valoresComplementos.filter((c) => c.tipo === 'borda').map((c) => c.nome),
    valoresComplementos.filter((c) => c.tipo !== 'borda').map((c) => c.nome).join(', '),
  ].filter(Boolean).join(' + ');
  return {
    ...calculado,
    descricao: [tamanho ? `${nomes}, ${tamanho}` : nomes, extras].filter(Boolean).join(' + '),
    variacoes: lista.map((l) => l.variacaoId),
    porPeso: primeiro.tipo === 'peso',
    vaiCozinha: sabores.some((s) => s.vai_cozinha),
  };
}

/** CAR-006: "19 · Calabresa" na comanda, na cozinha e no pedido; sem número, só o nome. */
export const nomeComNumero = (p: { nome: string; numero: number | null } | undefined) =>
  !p ? '' : p.numero ? `${String(p.numero).padStart(2, '0')} · ${p.nome}` : p.nome;

// ── Administração (Produtos e cardápio, Promoções) ─────────────────────────

export const categoriaSchema = z.object({ nome: texto, ordem: z.number().int().default(0) });
export const tamanhoSchema = z.object({ nome: texto, fatias: z.number().int().positive().nullish(), ordem: z.number().int().default(0) });

export async function criarCategoria(db: Db, ator: Ator, entrada: z.input<typeof categoriaSchema>) {
  exigir(ator, 'pr_preco');
  const d = categoriaSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const c = await trx.insertInto('categoria').values(d).returningAll().executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'categoria.criar', entidade: 'categoria', entidade_id: c.id, depois: c });
    return c;
  });
}

export async function criarTamanho(db: Db, ator: Ator, entrada: z.input<typeof tamanhoSchema>) {
  exigir(ator, 'pr_preco');
  const d = tamanhoSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const t = await trx.insertInto('tamanho').values({ ...d, fatias: d.fatias ?? null }).returningAll().executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'tamanho.criar', entidade: 'tamanho', entidade_id: t.id, depois: t });
    return t;
  });
}

const precosComplementoSchema = z
  .array(z.object({ tamanhoId: id.nullable(), centavos }))
  .min(1)
  .refine((ps) => new Set(ps.map((p) => p.tamanhoId)).size === ps.length, 'Um preço por tamanho');

const canaisVenda = z.array(z.enum([...CANAIS, 'cardapio'])).min(1).max(5).refine(v => new Set(v).size === v.length);
const precosSchema = z.array(z.object({ canaisVenda: canaisVenda.optional(), tamanhoId: id.nullable(), centavos, sabor: z.string().trim().max(60).default('') })).min(1)
  .refine((ps) => new Set(ps.map((p) => [p.tamanhoId, p.sabor.toLowerCase()].join('|'))).size === ps.length, 'Um preço por tamanho e sabor');

const diasVendaSchema = z.array(z.number().int().min(0).max(6)).min(1).max(7)
  .refine(dias => new Set(dias).size === dias.length, 'Cada dia só pode ser escolhido uma vez.')
  .transform(dias => dias.sort((a, b) => a - b));

export const produtoSchema = z.object({
  categoriaId: id,
  nome: texto,
  descricao: opcional,
  tipo: z.enum(TIPOS_PRODUTO),
  controlaEstoque: z.boolean().default(false),
  /** PED-005: sem valor, liga em tudo menos nas bebidas (categoria com "bebida" no nome). */
  vaiCozinha: z.boolean().nullish(),
  estoqueItemId: id.nullish(),
  /** Milésimos: 1000 = uma unidade do item por unidade vendida. */
  estoqueQuantidade: z.number().int().positive().default(1000),
  turnos: z.array(z.enum(['almoco', 'noite'])).min(1).default(['almoco', 'noite']),
  diasVenda: diasVendaSchema.default([0, 1, 2, 3, 4, 5, 6]),
  /** CAR-006: número no cardápio; único entre os produtos ativos. */
  numero: z.number().int().min(1).max(999).nullish().transform((v) => v ?? null),
  ordem: z.number().int().default(0),
  precos: precosSchema,
});

/** CAR-006: o número já usado por outro produto ativo é recusado, dizendo de quem é. */
async function conferirNumero(trx: Kysely<Database>, numero: number | null | undefined, produtoId?: string) {
  if (!numero) return;
  const dono = await trx
    .selectFrom('produto')
    .select(['id', 'nome'])
    .where('numero', '=', numero)
    .where('ativo', '=', true)
    .$if(!!produtoId, (q) => q.where('id', '<>', produtoId ?? ''))
    .executeTakeFirst();
  if (dono) throw new ErroDeRegra('numero_em_uso', `O número ${String(numero).padStart(2, '0')} já é de ${dono.nome}`, 409);
}

function conferirPrecos(tipo: TipoProduto, precos: z.output<typeof precosSchema>): void {
  if (precos.some((p) => p.sabor) && (tipo === 'pizza' || tipo === 'peso' || precos.some((p) => !p.sabor))) {
    throw new ErroDeRegra('sabor_invalido', 'Informe todos os sabores em um item ou produto com tamanhos');
  }
  if (porTamanho(tipo) && precos.some((p) => p.tamanhoId === null)) throw new ErroDeRegra('tamanho_obrigatorio', 'Produto com tamanhos tem preço por tamanho');
  if (tipo === 'item' && precos.some((p) => p.tamanhoId !== null)) {
    throw new ErroDeRegra('preco_unico', 'Item tem um preço só, sem tamanho');
  }
  if (tipo === 'peso' && (precos.length !== 1 || precos[0]?.tamanhoId !== null)) {
    throw new ErroDeRegra('preco_unico', 'Produto por peso tem um preço só: o do quilo');
  }
}

/**
 * CAT-001: o produto só tem preço nos tamanhos da categoria dele. Categoria ainda sem tamanhos
 * escolhidos passa a usar os do primeiro produto com tamanhos (cadastro pela API e exemplos).
 */
async function conferirTamanhosDaCategoria(trx: Kysely<Database>, categoriaId: string, precos: Array<{ tamanhoId: string | null }>) {
  const usados = [...new Set(precos.map((p) => p.tamanhoId).filter((t): t is string => !!t))];
  if (!usados.length) return;
  const daCategoria = (await trx.selectFrom('categoria_tamanho').select('tamanho_id').where('categoria_id', '=', categoriaId).execute()).map((x) => x.tamanho_id);
  if (!daCategoria.length) {
    await trx.insertInto('categoria_tamanho').values(usados.map((tamanho_id) => ({ categoria_id: categoriaId, tamanho_id }))).execute();
    return;
  }
  const fora = usados.filter((t) => !daCategoria.includes(t));
  if (!fora.length) return;
  const [nomes, categoria] = await Promise.all([
    trx.selectFrom('tamanho').select('nome').where('id', 'in', fora).execute(),
    trx.selectFrom('categoria').select('nome').where('id', '=', categoriaId).executeTakeFirst(),
  ]);
  throw new ErroDeRegra('tamanho_fora_da_categoria', `${nomes.map((t) => t.nome).join(' e ')} não ${fora.length === 1 ? 'é tamanho' : 'são tamanhos'} de ${categoria?.nome ?? 'esta categoria'}: escolha em Categorias e tamanhos`);
}

export async function criarProduto(db: Db, ator: Ator, entrada: z.input<typeof produtoSchema>) {
  exigir(ator, 'pr_preco');
  const { precos, categoriaId, controlaEstoque, vaiCozinha, estoqueItemId, estoqueQuantidade, diasVenda, ...d } = produtoSchema.parse(entrada);
  conferirPrecos(d.tipo, precos);
  return db.transaction().execute(async (trx) => {
    await conferirNumero(trx, d.numero);
    await conferirTamanhosDaCategoria(trx, categoriaId, precos);
    // EST-002: controlar no estoque sem escolher o item cria o item com o nome do produto.
    const categoria = await trx.selectFrom('categoria').select('nome').where('id', '=', categoriaId).executeTakeFirst();
    const item = controlaEstoque && !estoqueItemId && d.tipo === 'item' ? await itemDoProduto(trx, ator.id, d.nome, categoria?.nome) : (estoqueItemId ?? null);
    const p = await trx
      .insertInto('produto')
      .values({
        ...d,
        categoria_id: categoriaId,
        dias_venda: diasVenda,
        controla_estoque: controlaEstoque,
        vai_cozinha: vaiCozinha ?? !(d.tipo !== 'pizza' && /bebida/i.test(categoria?.nome ?? '')),
        estoque_item_id: item,
        estoque_quantidade_mil: estoqueQuantidade,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .insertInto('variacao')
      .values(precos.map((x) => ({ produto_id: p.id, canais_venda: x.canaisVenda, sabor: x.sabor, tamanho_id: x.tamanhoId, preco_centavos: x.centavos })))
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'produto.criar', entidade: 'produto', entidade_id: p.id, depois: { ...d, categoriaId, precos } });
    return p;
  });
}

/** Sem os padrões do cadastro: o que não vier fica como está. */
export const alteracaoProdutoSchema = z
  .object({
    categoriaId: id,
    nome: texto,
    descricao: opcional,
    controlaEstoque: z.boolean(),
    vaiCozinha: z.boolean(),
    estoqueItemId: id.nullable(),
    estoqueQuantidade: z.number().int().positive(),
    turnos: z.array(z.enum(['almoco', 'noite'])).min(1),
    diasVenda: diasVendaSchema,
    numero: z.number().int().min(1).max(999).nullable(),
    ordem: z.number().int(),
    /** CAR-003 (d): qualquer troca de tipo; preço único ↔ pizza exige os preços novos juntos. */
    tipo: z.enum(TIPOS_PRODUTO),
    /** Os preços na mesma operação, para tipo e preços nunca ficarem em desacordo. */
    precos: precosSchema,
  })
  .partial();

export async function alterarProduto(db: Db, ator: Ator, produtoId: string, entrada: z.input<typeof alteracaoProdutoSchema>) {
  exigir(ator, 'pr_preco');
  const d = alteracaoProdutoSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('produto').selectAll().where('id', '=', produtoId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Produto');
    if (d.numero !== undefined) await conferirNumero(trx, d.numero, produtoId);
    const tipo = d.tipo ?? antes.tipo;
    if (porTamanho(tipo) !== porTamanho(antes.tipo) && !d.precos) throw new ErroDeRegra('precos_obrigatorios', 'Ao trocar entre preço por tamanho e preço único, informe os preços novos');
    if (d.precos) conferirPrecos(tipo, d.precos);
    // CAT-001: os preços (novos ou os de agora, ao trocar de categoria) só nos tamanhos da categoria.
    if (d.precos || d.categoriaId) {
      const precos = d.precos ?? (await trx.selectFrom('variacao').select('tamanho_id as tamanhoId').where('produto_id', '=', produtoId).where('ativo', '=', true).execute());
      await conferirTamanhosDaCategoria(trx, d.categoriaId ?? antes.categoria_id, precos);
    }
    // EST-002: ligou o controle sem escolher o item: cria o item com o nome do produto.
    const semItem = d.estoqueItemId === null || (d.estoqueItemId === undefined && !antes.estoque_item_id);
    if (d.controlaEstoque && semItem && (d.tipo ?? antes.tipo) === 'item') {
      const categoria = await trx.selectFrom('categoria').select('nome').where('id', '=', d.categoriaId ?? antes.categoria_id).executeTakeFirst();
      d.estoqueItemId = await itemDoProduto(trx, ator.id, d.nome ?? antes.nome, categoria?.nome);
    }
    const depois = await trx
      .updateTable('produto')
      .set({
        ...(d.tipo && { tipo: d.tipo }),
        ...(d.categoriaId && { categoria_id: d.categoriaId }),
        ...(d.nome && { nome: d.nome }),
        ...(d.descricao !== undefined && { descricao: d.descricao }),
        ...(d.controlaEstoque !== undefined && { controla_estoque: d.controlaEstoque }),
        ...(d.vaiCozinha !== undefined && { vai_cozinha: d.vaiCozinha }),
        ...(d.estoqueItemId !== undefined && { estoque_item_id: d.estoqueItemId }),
        ...(d.estoqueQuantidade !== undefined && { estoque_quantidade_mil: d.estoqueQuantidade }),
        ...(d.turnos && { turnos: d.turnos }),
        ...(d.diasVenda && { dias_venda: d.diasVenda }),
        ...(d.ordem !== undefined && { ordem: d.ordem }),
        ...(d.numero !== undefined && { numero: d.numero }),
        atualizado_em: new Date(),
      })
      .where('id', '=', produtoId)
      .returningAll()
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'produto.alterar', entidade: 'produto', entidade_id: produtoId, antes, depois });
    if (d.precos) await gravarPrecos(trx, ator, produtoId, d.precos);
    return depois;
  });
}

/**
 * Troca os preços do produto. A variação de um tamanho que já existia é atualizada, não
 * recriada, para pedidos antigos continuarem ligados a ela; a que sai fica inativa.
 */
export async function definirPrecos(db: Db, ator: Ator, produtoId: string, entrada: z.input<typeof precosSchema>) {
  exigir(ator, 'pr_preco');
  const precos = precosSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const produto = await trx.selectFrom('produto').select(['tipo', 'categoria_id']).where('id', '=', produtoId).forUpdate().executeTakeFirst();
    if (!produto) throw naoEncontrado('Produto');
    conferirPrecos(produto.tipo, precos);
    await conferirTamanhosDaCategoria(trx, produto.categoria_id, precos);
    return gravarPrecos(trx, ator, produtoId, precos);
  });
}

async function gravarPrecos(trx: Kysely<Database>, ator: Ator, produtoId: string, precos: z.output<typeof precosSchema>) {
  const antes = await trx.selectFrom('variacao').selectAll().where('produto_id', '=', produtoId).execute();
  for (const x of precos) {
    const existente = antes.find((v) => v.tamanho_id === x.tamanhoId && v.sabor.toLowerCase() === x.sabor.toLowerCase());
    if (existente) {
      await trx.updateTable('variacao').set({ canais_venda: x.canaisVenda, sabor: x.sabor, preco_centavos: x.centavos, ativo: true }).where('id', '=', existente.id).execute();
    } else {
      await trx.insertInto('variacao').values({ produto_id: produtoId, canais_venda: x.canaisVenda, sabor: x.sabor, tamanho_id: x.tamanhoId, preco_centavos: x.centavos }).execute();
    }
  }
  const saem = antes.filter((v) => !precos.some((x) => x.tamanhoId === v.tamanho_id && v.sabor.toLowerCase() === x.sabor.toLowerCase())).map((v) => v.id);
  if (saem.length) await trx.updateTable('variacao').set({ ativo: false }).where('id', 'in', saem).execute();
  const depois = await trx.selectFrom('variacao').selectAll().where('produto_id', '=', produtoId).execute();
  await registrarAuditoria(trx, { autor_id: ator.id, acao: 'produto.precos', entidade: 'produto', entidade_id: produtoId, antes, depois });
  return depois;
}

/** Liga ou desliga no cardápio (C-12): não mexe no estoque. */
export async function definirDisponivel(db: Db, ator: Ator, produtoId: string, disponivel: boolean, variacaoId?: string) {
  exigir(ator, 'pr_disp');
  return db.transaction().execute(async (trx) => {
    if (variacaoId) {
      const v = await trx.updateTable('variacao').set({ disponivel }).where('id', '=', variacaoId)
        .where('produto_id', '=', produtoId).where('ativo', '=', true).returning(['id', 'disponivel']).executeTakeFirst();
      if (!v) throw naoEncontrado('Variação');
      await registrarAuditoria(trx, { autor_id: ator.id, acao: 'produto.disponibilidade', entidade: 'produto', entidade_id: produtoId, depois: { variacaoId, disponivel } });
      return v;
    }
    const r = await trx
      .updateTable('produto')
      .set({ disponivel, atualizado_em: new Date() })
      .where('id', '=', produtoId)
      .returning(['id', 'nome', 'disponivel'])
      .executeTakeFirst();
    if (!r) throw naoEncontrado('Produto');
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'produto.disponibilidade', entidade: 'produto', entidade_id: produtoId, depois: { disponivel } });
    return r;
  });
}

export const complementoSchema = z
  .object({
    tipo: z.enum(['borda', 'adicional']),
    nome: texto,
    /** CAR-006: borda que já vem marcada. */
    padrao: z.boolean().default(false),
    precos: precosComplementoSchema,
    categorias: z.array(id).min(1),
  })
  .refine((c) => !c.padrao || c.tipo === 'borda', { message: 'Só borda pode vir marcada', path: ['padrao'] });

export async function criarComplemento(db: Db, ator: Ator, entrada: z.input<typeof complementoSchema>) {
  exigir(ator, 'pr_preco');
  const { precos, categorias, ...d } = complementoSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    // CAR-006: a nova vai para o fim, na ordem em que foi cadastrada.
    const { ultima } = await trx.selectFrom('complemento').select(sql<number>`coalesce(max(ordem), 0)::int`.as('ultima')).executeTakeFirstOrThrow();
    const c = await trx.insertInto('complemento').values({ ...d, ordem: ultima + 1 }).returning('id').executeTakeFirstOrThrow();
    await trx
      .insertInto('complemento_preco')
      .values(precos.map((x) => ({ complemento_id: c.id, tamanho_id: x.tamanhoId, preco_centavos: x.centavos })))
      .execute();
    await trx.insertInto('complemento_categoria').values(categorias.map((categoria_id) => ({ complemento_id: c.id, categoria_id }))).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'complemento.criar', entidade: 'complemento', entidade_id: c.id, depois: { ...d, precos, categorias } });
    return c;
  });
}

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato aaaa-mm-dd');
const hora = z
  .string()
  .regex(/^\d{2}:\d{2}$/, 'Hora no formato hh:mm')
  .transform((h) => `${h}:00`);

export const promocaoSchema = z
  .object({
    nome: texto,
    descricao: opcional,
    tipo: z.enum(['percentual', 'preco_fixo', 'divulgacao']),
    /** Divulgação: zero (não mexe no preço). */
    valor: z.number().int().min(0),
    inicio: data,
    fim: data.nullish(),
    diasSemana: z.array(z.number().int().min(0).max(6)).default([]),
    horaInicio: hora.nullish(),
    horaFim: hora.nullish(),
    canais: z.array(z.enum(CANAIS)).min(1),
    estado: z.enum(['ativa', 'rascunho']).default('ativa'),
    /** Na divulgação, os produtos são opcionais (só servem de link padrão). */
    alvos: z.array(z.object({ produtoId: id, variacaoId: id.nullish().transform((v) => v ?? null) })).default([]),
    /** PRM-001: ao tocar no carrossel. Sem link: o produto da promoção. */
    link: z
      .object({ tipo: z.enum(['produto', 'categoria', 'nenhum']), id: id.nullish().transform((v) => v ?? null) })
      .nullish()
      .transform((v) => v ?? null),
  })
  .refine((p) => p.tipo === 'divulgacao' || p.alvos.length > 0, { message: 'Escolha pelo menos um produto', path: ['alvos'] })
  .refine((p) => (p.tipo === 'divulgacao' ? p.valor === 0 : p.valor > 0), { message: 'Informe o desconto', path: ['valor'] })
  .refine((p) => !p.link || (p.link.tipo === 'nenhum') === !p.link.id, { message: 'Escolha para onde o toque leva', path: ['link'] })
  .refine((p) => p.tipo !== 'percentual' || p.valor <= 10_000, { message: 'Percentual até 100%', path: ['valor'] })
  .refine((p) => !p.fim || p.fim >= p.inicio, { message: 'O fim vem depois do início', path: ['fim'] })
  .refine((p) => !p.horaInicio === !p.horaFim, { message: 'Informe o início e o fim do horário', path: ['horaFim'] });

export async function criarPromocao(db: Db, ator: Ator, entrada: z.input<typeof promocaoSchema>) {
  exigir(ator, 'pr_preco');
  const { alvos, diasSemana, horaInicio, horaFim, fim, link, ...d } = promocaoSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const p = await trx
      .insertInto('promocao')
      .values({ ...d, fim: fim ?? null, dias_semana: diasSemana, hora_inicio: horaInicio ?? null, hora_fim: horaFim ?? null, link_tipo: link?.tipo ?? null, link_id: link?.id ?? null })
      .returning('id')
      .executeTakeFirstOrThrow();
    if (alvos.length) await trx.insertInto('promocao_alvo').values(alvos.map((a) => ({ promocao_id: p.id, produto_id: a.produtoId, variacao_id: a.variacaoId }))).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'promocao.criar', entidade: 'promocao', entidade_id: p.id, depois: entrada });
    return p;
  });
}

export async function definirEstadoPromocao(db: Db, ator: Ator, promocaoId: string, estado: 'ativa' | 'pausada') {
  exigir(ator, 'pr_preco');
  return db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('promocao').select(['estado']).where('id', '=', promocaoId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Promoção');
    await trx.updateTable('promocao').set({ estado }).where('id', '=', promocaoId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'promocao.estado', entidade: 'promocao', entidade_id: promocaoId, antes, depois: { estado } });
    return { id: promocaoId, estado };
  });
}

/**
 * PRC-004 (b): editar tudo, inclusive valendo. Vale para os itens lançados dali em diante; os
 * pedidos já feitos guardam o preço de quando foram lançados.
 */
export async function alterarPromocao(db: Db, ator: Ator, promocaoId: string, entrada: z.input<typeof promocaoSchema>) {
  exigir(ator, 'pr_preco');
  const { alvos, diasSemana, horaInicio, horaFim, fim, estado, link, ...d } = promocaoSchema.parse(entrada);
  return db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('promocao').selectAll().where('id', '=', promocaoId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Promoção');
    // Pausada continua pausada; rascunho pode virar ativa ao salvar.
    const novoEstado = antes.estado === 'pausada' ? 'pausada' : estado;
    await trx
      .updateTable('promocao')
      .set({ ...d, estado: novoEstado, fim: fim ?? null, dias_semana: diasSemana, hora_inicio: horaInicio ?? null, hora_fim: horaFim ?? null, link_tipo: link?.tipo ?? null, link_id: link?.id ?? null })
      .where('id', '=', promocaoId)
      .execute();
    await trx.deleteFrom('promocao_alvo').where('promocao_id', '=', promocaoId).execute();
    if (alvos.length) await trx.insertInto('promocao_alvo').values(alvos.map((a) => ({ promocao_id: promocaoId, produto_id: a.produtoId, variacao_id: a.variacaoId }))).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'promocao.alterar', entidade: 'promocao', entidade_id: promocaoId, antes, depois: entrada });
    return { id: promocaoId };
  });
}

const diaEmSaoPaulo = (instante: Date, deslocamentoDias = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(instante.getTime() + deslocamentoDias * 86_400_000));

/** PRC-004 (d): encerrar agora; termina ontem para já não valer hoje, e fica no histórico. */
export async function encerrarPromocao(db: Db, ator: Ator, promocaoId: string, instante = new Date()) {
  exigir(ator, 'pr_preco');
  return db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('promocao').select(['inicio', 'fim']).where('id', '=', promocaoId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Promoção');
    const ontem = diaEmSaoPaulo(instante, -1);
    // Agendada para depois: o início também recua, para a data final não ficar antes dele.
    await trx.updateTable('promocao').set({ fim: ontem, ...(antes.inicio > ontem && { inicio: ontem }) }).where('id', '=', promocaoId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'promocao.encerrar', entidade: 'promocao', entidade_id: promocaoId, antes, depois: { fim: ontem } });
    return { id: promocaoId };
  });
}

/** PRC-004 (d): excluir só rascunho ou promoção que nunca entrou em pedido (o histórico dos pedidos cita a promoção). */
export async function excluirPromocao(db: Db, ator: Ator, promocaoId: string) {
  exigir(ator, 'pr_preco');
  return db.transaction().execute(async (trx) => {
    const antes = await trx.selectFrom('promocao').selectAll().where('id', '=', promocaoId).forUpdate().executeTakeFirst();
    if (!antes) throw naoEncontrado('Promoção');
    const usada = await trx
      .selectFrom('pedido_item')
      .select('id')
      .where(sql<boolean>`promocoes @> ${JSON.stringify([{ id: promocaoId }])}::jsonb`)
      .executeTakeFirst();
    if (usada && antes.estado !== 'rascunho') throw new ErroDeRegra('promocao_usada', 'Esta promoção já entrou em pedidos: encerre em vez de excluir, para o histórico continuar certo', 409);
    await trx.deleteFrom('promocao_alvo').where('promocao_id', '=', promocaoId).execute();
    await trx.deleteFrom('promocao').where('id', '=', promocaoId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'promocao.excluir', entidade: 'promocao', entidade_id: promocaoId, antes });
  });
}

/** Promoções para a tela de administração, com a situação de agora (agendada, encerrada…). */
/** PRM-001: imagem do carrossel; `entrada` nula tira. Quem altera preços cuida dela. */
export async function trocarImagemDaPromocao(db: Db, dir: string, ator: Ator, promocaoId: string, entrada: unknown | null) {
  exigir(ator, 'pr_preco');
  const antes = await db.selectFrom('promocao').select('imagem').where('id', '=', promocaoId).executeTakeFirst();
  if (!antes) throw naoEncontrado('Promoção');
  const arquivo = entrada === null ? null : await guardarFoto(dir, entrada);
  await db.transaction().execute(async (trx) => {
    await trx.updateTable('promocao').set({ imagem: arquivo }).where('id', '=', promocaoId).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: arquivo ? 'promocao.imagem' : 'promocao.tirar_imagem', entidade: 'promocao', entidade_id: promocaoId, antes, depois: { imagem: arquivo } });
  });
  await apagarFoto(dir, antes.imagem);
  return { foto: urlDaFoto(arquivo) };
}

export async function listarPromocoes(db: Kysely<Database>, instante = new Date()) {
  return (await carregarPromocoes(db)).map((p) => ({ ...p, situacao: situacao(p, instante) }));
}
