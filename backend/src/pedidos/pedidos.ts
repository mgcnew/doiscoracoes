import { disponiveisParaEntrega } from '../acesso/escala.ts';
import { sql, type Insertable, type Kysely } from 'kysely';
import { z } from 'zod';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { CANAIS, calcularItem } from '../catalogo/catalogo.ts';
import { aplicarDescontoManual, horaLocal, FUSO } from '../catalogo/preco.ts';
import type { Db } from '../db/index.ts';
import type { Canal, Database, EtapaPedido, PedidoItemTable } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';
import { periodoParaDespacho } from '../entregas/pendencias.ts';
import { registrarAviso, registrarComanda } from '../integracoes/eventos.ts';
import { registrarCupom } from '../integracoes/cupom.ts';
import { avisarEquipe } from '../integracoes/push.ts';
import { sincronizarPedido } from '../estoque/vendas.ts';
import { calcularTaxaEntrega, rotaDoAmbiente, type CalculaRota } from '../integracoes/rota.ts';
import { taxaDeServico, valorDoDesconto } from '../pagamentos/alocacao.ts';
import { avisarPedidos } from './avisos.ts';
import { buscarConta } from '../pagamentos/pagamentos.ts';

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
  variacaoId: z.uuid().optional(), tamanhoId: z.uuid().nullish(),
  complementos: z.array(z.uuid()).max(10).default([]),
  observacao: opcional,
  desconto: descontoSchema.nullish(),
  /** Comida por peso: o peso pesado, em gramas (até 20 kg). Só para produto por peso. */
  pesoGramas: z.number().int().min(1).max(20_000).nullish(),
});

export const novoPedidoSchema = z
  .object({
    destinoComanda: z.enum(['caixa', 'local', 'nenhum']).optional(),
    canal: z.enum(CANAIS),
    mesa: z.number().int().positive().nullish(),
    clienteNome: opcional,
    clienteTelefone: opcional,
    endereco: opcional,
    /** CLI-004: cidade do endereço em campos, para conferir as cidades atendidas. */
    enderecoCidade: opcional,
    /** CLI-005: nome do endereço novo (Casa, Trabalho...), guardado no cliente. */
    enderecoRotulo: z.string().trim().min(1).max(40).nullish(),
    taxaEntregaCentavos: z.number().int().min(0).nullish(),
    /** FIN-040: motivo da taxa à mão (cálculo falhou, ou endereço fora da área liberado pela equipe). */
    taxaEntregaMotivo: opcional,
    /** C-Q04: desconto ou frete grátis na taxa cobrada; a remuneração continua pela taxa calculada. */
    descontoEntrega: z.object({ valor: z.number().int().positive(), motivo: texto }).nullish(),
    observacao: opcional,
    /** PED-004: como o cliente combinou pagar (ex.: "Dinheiro na entrega, troco para 100,00"); obrigatório no delivery. */
    pagamentoCombinado: z.string().trim().min(1).max(120).nullish(),
    /** C-Q14: pedido de balcão que o funcionário leva; vira débito dele pelo preço do cardápio. */
    consumoFuncionarioId: z.uuid().nullish(),
    /** CLI-003: um proprietário libera só este pedido de cliente bloqueado, com motivo. */
    liberarBloqueio: z.object({ motivo: texto }).nullish(),
    itens: z.array(itemSchema).min(1).max(60),
  })
  .refine((p) => (p.canal === 'salao') === (p.mesa != null), { message: 'Pedido do salão tem mesa; os outros não', path: ['mesa'] })
  .refine((p) => p.canal !== 'delivery' || (p.clienteNome && p.endereco), { message: 'Delivery precisa do nome do cliente e do endereço', path: ['endereco'] })
  .refine((p) => p.canal !== 'delivery' || p.pagamentoCombinado, { message: 'Delivery precisa da forma de pagamento combinada com o cliente', path: ['pagamentoCombinado'] })
  .refine((p) => !p.pagamentoCombinado || p.canal === 'delivery' || p.canal === 'retirada', { message: 'Só delivery e retirada têm pagamento combinado', path: ['pagamentoCombinado'] })
  .refine((p) => !p.consumoFuncionarioId || p.canal === 'balcao', { message: 'Consumo de funcionário é pedido de balcão', path: ['consumoFuncionarioId'] })
  .refine((p) => p.canal === 'delivery' || !p.taxaEntregaCentavos, { message: 'Só delivery tem taxa de entrega', path: ['taxaEntregaCentavos'] });
export type NovoPedido = z.input<typeof novoPedidoSchema>;

// ── Leitura ────────────────────────────────────────────────────────────────

export interface ItemDoPedido {
  id: string;
  quantidade: number;
  /** Unidades canceladas (C-Q03); a linha fica para o histórico. */
  quantidadeCancelada: number;
  descricao: string;
  /** Comida por peso: gramas pesadas (o prato não vai para a cozinha). */
  pesoGramas: number | null;
  /** PED-005: aparece na tela da cozinha (as bebidas, não). */
  vaiCozinha: boolean;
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
  origem: 'equipe' | 'cardapio' | 'mesa';
  etapa: EtapaPedido;
  mesa: number | null;
  comandaId: string | null;
  clienteNome: string | null;
  clienteTelefone: string | null;
  endereco: string | null;
  observacao: string | null;
  taxaEntrega: number;
  /** C-Q04: taxa pela regra da rota, antes do desconto; é a remuneração do entregador. */
  taxaCalculada: number;
  descontoEntregaMotivo: string | null;
  taxaEntregaManual: boolean;
  /** EST-02: distância da rota, quando a taxa veio do cálculo. */
  distanciaMetros: number | null;
  subtotal: number;
  /** PRC-005: desconto na conta do pedido avulso, sobre o subtotal; na mesa, o desconto é da comanda. */
  descontoConta: number;
  /** Taxa de serviço do pedido avulso (FIN-068), sobre o subtotal com desconto; na mesa, a taxa é da comanda. */
  servico: number;
  total: number;
  /** Já pago neste pedido avulso, ou na comanda inteira quando é de mesa. */
  pago: number;
  /** FIN-005: o que foi deixado no fiado do pedido avulso (quita a conta sem ser pagamento). */
  fiado: number;
  entregador: { id: string; nome: string } | null;
  criadoPor: string | null;
  /** AVI-001: quem lançou (o garçom da mesa recebe o aviso de pronto). */
  criadoPorId: string | null;
  motivoRecusa: string | null;
  motivoCancelamento: string | null;
  /** FIN-038: alterado depois de pronto ou despachado. */
  alteradoEm: Date | null;
  /** FIN-035: como o cliente do cardápio disse que vai pagar (não é pagamento). */
  pagamentoIntencao: string | null;
  /** C-Q14: consumo deste funcionário; o valor vai para o saldo dele e conta como pago. */
  consumoDe: string | null;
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
  const comandas = [...new Set(pedidos.map((p) => p.comanda_id).filter((c): c is string => !!c))];
  const consumos = pedidos.some((p) => p.consumo_funcionario_id)
    ? await db.selectFrom('adiantamento').select(['pedido_id', 'valor_centavos']).where('pedido_id', 'in', ids).execute()
    : [];
  const avulsos = pedidos.filter((p) => !p.comanda_id).map((p) => p.id);
  const [itens, eventos, pagos, fiados] = await Promise.all([
    db.selectFrom('pedido_item').selectAll().where('pedido_id', 'in', ids).orderBy('ordem').execute(),
    db
      .selectFrom('pedido_evento')
      .leftJoin('pessoa', 'pessoa.id', 'pedido_evento.autor_id')
      .select(['pedido_evento.pedido_id', 'pedido_evento.ocorrido_em', 'pedido_evento.evento', 'pessoa.nome as autor'])
      .where('pedido_id', 'in', ids)
      .orderBy('pedido_evento.id')
      .execute(),
    db
      .selectFrom('pagamento')
      .select(['comanda_id', 'pedido_id', sql<number>`sum(valor_centavos)::int`.as('pago')])
      .where((eb) => eb.or([eb('pedido_id', 'in', ids), ...(comandas.length ? [eb('comanda_id', 'in', comandas)] : [])]))
      .groupBy(['comanda_id', 'pedido_id'])
      .execute(),
    avulsos.length
      ? db.selectFrom('conta_receber').select(['pedido_id', sql<number>`sum(valor_centavos)::int`.as('valor')]).where('pedido_id', 'in', avulsos).groupBy('pedido_id').execute()
      : [],
  ]);
  const pagoEm = new Map(pagos.map((l) => [l.comanda_id ?? l.pedido_id ?? '', l.pago]));
  return pedidos.map((p) => {
    const meus = itens
      .filter((i) => i.pedido_id === p.id)
      .map((i) => ({
        id: i.id,
        quantidade: i.quantidade,
        quantidadeCancelada: i.quantidade_cancelada,
        descricao: i.descricao,
        pesoGramas: i.peso_gramas,
        vaiCozinha: i.vai_cozinha,
        unitario: i.unitario_centavos,
        desconto: i.desconto_centavos,
        descontoMotivo: i.desconto_motivo,
        observacao: i.observacao,
        total: (i.quantidade - i.quantidade_cancelada) * (i.unitario_centavos - i.desconto_centavos),
      }));
    const subtotal = meus.reduce((t, i) => t + i.total, 0);
    const descontoConta = p.comanda_id || !p.desconto_tipo || !p.desconto_valor ? 0 : valorDoDesconto(subtotal, { tipo: p.desconto_tipo, valor: p.desconto_valor });
    const servico = p.comanda_id || p.servico_removido_em ? 0 : taxaDeServico(subtotal - descontoConta, p.servico_centesimos);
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
      // ENT-003: o cliente paga a taxa e as novas tentativas; a remuneração segue a taxa calculada.
      taxaEntrega: p.taxa_entrega_centavos + p.taxa_nova_tentativa_centavos,
      taxaCalculada: p.taxa_calculada_centavos,
      descontoEntregaMotivo: p.desconto_entrega_motivo,
      taxaEntregaManual: p.taxa_entrega_manual,
      distanciaMetros: p.distancia_metros,
      subtotal,
      descontoConta,
      servico,
      total: subtotal - descontoConta + p.taxa_entrega_centavos + p.taxa_nova_tentativa_centavos + servico,
      pago: (pagoEm.get(p.comanda_id ?? p.id) ?? 0) + (consumos.find((c) => c.pedido_id === p.id)?.valor_centavos ?? 0),
      fiado: fiados.find((f) => f.pedido_id === p.id)?.valor ?? 0,
      entregador: p.entregador_id && p.entregador_nome ? { id: p.entregador_id, nome: p.entregador_nome } : null,
      criadoPor: p.criado_por_nome,
      criadoPorId: p.criado_por,
      motivoRecusa: p.motivo_recusa,
      motivoCancelamento: p.motivo_cancelamento,
      alteradoEm: p.alterado_em,
      pagamentoIntencao: p.pagamento_intencao,
      consumoDe: p.consumo_de,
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
    .leftJoin('pessoa as consumidor', 'consumidor.id', 'pedido.consumo_funcionario_id')
    .selectAll('pedido')
    .select(['entregador.nome as entregador_nome', 'criador.nome as criado_por_nome', 'consumidor.nome as consumo_de']);
}

export async function listarPedidos(db: Kysely<Database>, ids: string[]): Promise<PedidoDetalhe[]> {
  return ids.length ? detalhar(db, (q) => q.where('pedido.id', 'in', ids)) : [];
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
  return detalhar(db, (q) => q.where((eb) => eb.or([eb('pedido.etapa', 'in', ATIVAS), eb.and([eb('comanda.id', 'is not', null), eb('comanda.fechada_em', 'is', null), eb('pedido.etapa', 'not in', ['recusado', 'cancelado'])])])));
}

/** Pedidos encerrados ou recusados no dia de hoje (fuso de São Paulo). */
export async function historicoDoDia(db: Kysely<Database>, instante = new Date()): Promise<PedidoDetalhe[]> {
  const { data } = horaLocal(instante);
  return detalhar(db, (q) =>
    q.where(sql<boolean>`(pedido.criado_em at time zone ${FUSO})::date = ${data}::date`).where('pedido.etapa', 'in', ['concluido', 'recusado', 'cancelado']),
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
  const pedidos = abertas.length ? await detalhar(db, (q) => q.where('pedido.comanda_id', 'in', abertas.map((c) => c.id)).where('pedido.etapa', 'not in', ['recusado', 'cancelado'])) : [];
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
export async function criarPedido(db: Db, ator: Ator, entrada: NovoPedido, instante = new Date(), rota: CalculaRota | null = rotaDoAmbiente()): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_criar')) throw semPermissao();
  const d = novoPedidoSchema.parse(entrada);
  if (d.mesa != null) {
    const quantidade = await parametro(db, 'mesas_quantidade', 12);
    if (d.mesa > quantidade) throw new ErroDeRegra('mesa_invalida', `O salão tem ${quantidade} mesas`);
  }
  // CLI-003: cliente bloqueado não faz pedido novo; só um proprietário libera este, com motivo. Antes de tirar o número.
  const bloqueio = await bloqueioDoTelefone(db, d.clienteTelefone);
  if (bloqueio && !d.liberarBloqueio) throw new ErroDeRegra('cliente_bloqueado', `${bloqueio.nome} está bloqueado: ${bloqueio.motivo}. Só um proprietário libera este pedido.`, 409);
  if (bloqueio && !temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários liberam pedido de cliente bloqueado');
  const { taxaCalculada, taxaManual, taxaMotivo, distancia } =
    d.canal === 'delivery' ? await taxaDoEndereco(db, d.endereco ?? '', d.taxaEntregaCentavos, d.taxaEntregaMotivo, rota, d.enderecoCidade) : { taxaCalculada: 0, taxaManual: false, taxaMotivo: null, distancia: null };
  if (d.descontoEntrega) {
    if (d.canal !== 'delivery') throw new ErroDeRegra('dados_invalidos', 'Só delivery tem taxa de entrega');
    if (d.descontoEntrega.valor > taxaCalculada) throw new ErroDeRegra('desconto_invalido', 'O desconto passa da taxa de entrega');
    if (!pode(ator, 'ped_desc')) throw semPermissao('Você não tem permissão para dar desconto');
  }
  const temDesconto = d.itens.some((i) => i.desconto);
  if (temDesconto && !pode(ator, 'ped_desc')) throw semPermissao('Você não tem permissão para dar desconto');
  // C-Q14 (decisão de 03/12/2026): lança quem dá desconto em pedido; ninguém lança o próprio consumo.
  let funcionario: { id: string; nome: string } | null = null;
  if (d.consumoFuncionarioId) {
    if (!pode(ator, 'ped_desc')) throw semPermissao('Você não tem permissão para lançar consumo de funcionário');
    if (d.consumoFuncionarioId === ator.id) throw new ErroDeRegra('consumo_proprio', 'O consumo é lançado por outra pessoa, não por quem consome');
    funcionario = (await db.selectFrom('pessoa').select(['id', 'nome']).where('id', '=', d.consumoFuncionarioId).where('ativo', '=', true).executeTakeFirst()) ?? null;
    if (!funcionario) throw new ErroDeRegra('funcionario_invalido', 'Funcionário não encontrado ou desligado');
  }

  const itens = (await calcularLinhas(db, ator, d.canal, d.itens, instante)).map((l, ordem) => ({ ...l, ordem }));

  // Só pratos pesados ou itens que não vão para a cozinha (PED-005): o pedido entra pronto.
  const soPeso = itens.length > 0 && itens.every((l) => l.peso_gramas || l.vai_cozinha === false);
  const id = await db.transaction().execute(async (trx) => {
    const { valor: numero } = await trx
      .updateTable('contador')
      .set((eb) => ({ valor: eb('valor', '+', 1) }))
      .where('nome', '=', 'pedido')
      .returning('valor')
      .executeTakeFirstOrThrow();

    const comandaId = d.mesa != null ? await comandaAberta(trx, d.mesa, ator) : null;
    // FIN-032: o pedido fica no histórico do cliente cadastrado com o mesmo telefone. CLI-001: no
    // delivery, telefone novo cadastra o cliente junto, e endereço novo fica salvo no cliente.
    const clienteId = d.canal === 'delivery' ? await clienteDoDelivery(trx, ator, d.clienteTelefone, d.clienteNome, d.endereco, d.enderecoRotulo) : await clientePeloTelefone(trx, d.clienteTelefone);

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
        taxa_entrega_centavos: taxaCalculada - (d.descontoEntrega?.valor ?? 0),
        taxa_calculada_centavos: taxaCalculada,
        desconto_entrega_motivo: d.descontoEntrega?.motivo ?? null,
        desconto_entrega_por: d.descontoEntrega ? ator.id : null,
        taxa_entrega_manual: taxaManual,
        taxa_entrega_motivo: taxaMotivo,
        distancia_metros: distancia,
        observacao: d.observacao,
        // Só pratos pesados: já estão servidos, o pedido entra pronto e não passa pela cozinha.
        etapa: soPeso ? 'pronto' : 'preparo',
        criado_por: ator.id,
        criado_em: instante,
        preparo_em: instante,
        pronto_em: soPeso ? instante : null,
        // Na mesa, a taxa de serviço é da comanda; o consumo do funcionário não tem serviço.
        servico_centesimos: d.canal === 'salao' || funcionario ? 0 : await servicoDoCanal(trx, d.canal),
        consumo_funcionario_id: funcionario?.id ?? null,
        cliente_id: clienteId,
        pagamento_intencao: d.pagamentoCombinado ?? null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx.insertInto('pedido_item').values(itens.map((i) => ({ ...i, pedido_id: id }))).execute();
    await trx.insertInto('pedido_evento').values({ pedido_id: id, autor_id: ator.id, evento: 'Recebido e enviado para preparo' }).execute();
    if (d.pagamentoCombinado) await trx.insertInto('pedido_evento').values({ pedido_id: id, autor_id: ator.id, evento: `Pagamento combinado: ${d.pagamentoCombinado}` }).execute();
    if (funcionario) await trx.insertInto('pedido_evento').values({ pedido_id: id, autor_id: ator.id, evento: `Consumo de ${funcionario.nome}: vai para o saldo dele, descontado no acerto` }).execute();
    if (bloqueio && d.liberarBloqueio) await trx.insertInto('pedido_evento').values({ pedido_id: id, autor_id: ator.id, evento: `Cliente bloqueado; pedido liberado: ${d.liberarBloqueio.motivo}` }).execute();
    if (d.canal === 'delivery') {
      await trx
        .insertInto('pedido_evento')
        .values({ pedido_id: id, autor_id: ator.id, evento: taxaManual ? `Taxa de entrega informada pela equipe${taxaMotivo ? `: ${taxaMotivo}` : ''}` : `Taxa pela rota: ${((distancia ?? 0) / 1000).toFixed(1).replace('.', ',')} km` })
        .execute();
      if (d.descontoEntrega) {
        await trx.insertInto('pedido_evento').values({ pedido_id: id, autor_id: ator.id, evento: `Desconto na entrega: ${d.descontoEntrega.motivo}` }).execute();
      }
    }
    // Novo pedido imprime a via completa, mesmo quando só há bebidas. Clientes antigos
    // e lançamentos de outros fluxos continuam com a regra de preparo.
    if (d.destinoComanda === 'caixa') {
      await registrarComanda(trx, id, 'novo', {
        itens: itens.map(({ quantidade, descricao, observacao }) => ({ quantidade, descricao, observacao: observacao ?? null })),
      }, instante);
    } else if (!d.destinoComanda) {
      await registrarComanda(trx, id, 'novo', {}, instante);
    }
    await sincronizarPedido(trx, id, ator.id);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pedido.criar', entidade: 'pedido', entidade_id: id, depois: { numero, ...d } });
    return id;
  });
  avisarPedidos();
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

export interface OpcoesDaEtapa {
  entregadorId?: string | null;
  /** ENT-003: o motivo vai junto do evento (ex.: voltou sem entregar porque o cliente não atendeu). */
  motivo?: string | null;
  /** ENT-003: ao sair de novo depois de uma tentativa, a nova taxa cobrada do cliente, em centavos. */
  novaTaxa?: number | null;
  /** INT-005: despachado pelo PDV da loja, o cupom sai lá mesmo e não vai para a fila da Celark. */
  cupomAqui?: boolean;
}

export async function mudarEtapa(db: Db, ator: Ator, pedidoId: string, para: EtapaPedido, opcoes: OpcoesDaEtapa = {}, instante = new Date()): Promise<PedidoDetalhe> {
  await db.transaction().execute((trx) => mudarEtapaEm(trx, ator, pedidoId, para, opcoes, instante));
  avisarPedidos();
  const p = await buscarPedido(db, pedidoId);
  // AVI-001 (g): pronto avisa no celular o garçom da mesa (ou o caixa); só o que vai para a cozinha.
  if (para === 'pronto') {
    const itens = p.itens.filter((i) => i.quantidade > i.quantidadeCancelada && i.vaiCozinha).map((i) => `${i.quantidade - i.quantidadeCancelada}x ${i.descricao}`).join(', ');
    avisarEquipe(db, { tipo: 'pronto', numero: p.numero, canal: p.canal, mesa: p.mesa, criadoPor: p.criadoPorId, itens: itens || 'Pedido pronto' });
  }
  return p;
}

/** A troca de etapa dentro de uma transação já aberta (ENT-003 junta a ela o ajuste do entregador). */
export async function mudarEtapaEm(trx: Kysely<Database>, ator: Ator, pedidoId: string, para: EtapaPedido, opcoes: OpcoesDaEtapa, instante: Date): Promise<void> {
  const p = await trx.selectFrom('pedido').selectAll().where('id', '=', pedidoId).forUpdate().executeTakeFirst();
  if (!p) throw naoEncontrado('Pedido');
  const t = TRANSICOES.find((x) => x.de === p.etapa && x.para === para && (!x.canais || x.canais.includes(p.canal)));
  if (!t && para === 'preparo' && p.etapa !== 'pronto') throw await jaDecidido(trx, pedidoId, p.numero);
  if (!t) throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} não pode ir de "${p.etapa}" para "${para}"`, 409);

  // Cozinha marca pronto e volta para preparo (D-05); o entregador conclui a própria entrega.
  const cozinha = (p.etapa === 'preparo' && para === 'pronto') || (p.etapa === 'pronto' && para === 'preparo');
  const proprioEntregador = p.etapa === 'entrega' && para === 'concluido' && p.entregador_id === ator.id;
  if (!(pode(ator, 'ped_criar') || (cozinha && pode(ator, 'coz_preparo')) || proprioEntregador)) throw semPermissao();

  // PED-003: balcão e retirada só saem como retirados com a conta quitada (ou no fiado).
  if (para === 'concluido' && !p.comanda_id && (p.canal === 'balcao' || p.canal === 'retirada')) {
    const { falta } = await buscarConta(trx, { tipo: 'pedido', id: pedidoId });
    if (falta > 0) throw new ErroDeRegra('conta_em_aberto', `O pedido #${p.numero} ainda tem ${(falta / 100).toFixed(2).replace('.', ',')} a receber. Receba o pagamento antes de marcar como retirado.`, 409);
  }

  let entregador: string | null = p.entregador_id;
  let periodo: string | null = p.periodo_entregador_id;
  let evento = t.evento;
  if (para === 'entrega') {
    // C-07: entregador escolhido por quem despacha.
    if (!opcoes.entregadorId) throw new ErroDeRegra('entregador_obrigatorio', 'Escolha o entregador');
    const e = (await disponiveisParaEntrega(trx, instante)).find(pessoa => pessoa.id === opcoes.entregadorId);
    if (!e) throw new ErroDeRegra('entregador_invalido', 'Entregador indisponível neste turno');
    entregador = e.id;
    evento = `Saiu com ${e.nome}`;
    periodo = await periodoParaDespacho(trx, ator, e.id, instante);
    // ENT-003: na nova tentativa, a taxa cobrada do cliente cresce; a remuneração segue a taxa calculada.
    if (opcoes.novaTaxa && opcoes.novaTaxa > 0) {
      if (!p.saiu_em) throw new ErroDeRegra('sem_tentativa', 'Nova taxa só numa nova saída, depois de uma tentativa', 409);
      await trx.updateTable('pedido').set({ taxa_nova_tentativa_centavos: p.taxa_nova_tentativa_centavos + opcoes.novaTaxa }).where('id', '=', pedidoId).execute();
      evento += `, com nova taxa de entrega de ${reais(opcoes.novaTaxa)}`;
    }
  }
  if (opcoes.motivo?.trim()) evento += `: ${opcoes.motivo.trim()}`;
  if (p.etapa === 'entrega' && para === 'pronto') {
    entregador = null;
    periodo = null;
  }

  const coluna = COLUNA[para];
  // REL-001: a venda avulsa entra no faturamento quando é concluída; reabrir tira a data.
  const conclusao = p.comanda_id ? {} : para === 'concluido' ? { concluido_em: instante } : p.etapa === 'concluido' ? { concluido_em: null } : {};
  await trx
    .updateTable('pedido')
    .set({ etapa: para, entregador_id: entregador, periodo_entregador_id: periodo, ...conclusao, ...(coluna && { [coluna]: instante }) })
    .where('id', '=', pedidoId)
    .execute();
  await trx.insertInto('pedido_evento').values({ pedido_id: pedidoId, autor_id: ator.id, evento }).execute();
  // CLI-006: o endereço do pedido do cardápio entra na ficha do cliente quando a entrega é concluída.
  if (para === 'concluido' && p.canal === 'delivery' && p.origem === 'cardapio' && p.cliente_id && p.endereco) await guardarEnderecoNaFicha(trx, p.cliente_id, p.endereco, 'Do cardápio');
  // INT-002, INT-003: o pedido do cardápio confirmado vai para a cozinha; avisos ao cliente.
  if (p.etapa === 'aguardando' && para === 'preparo') {
    await registrarComanda(trx, pedidoId, 'novo', {}, instante);
    await registrarAviso(trx, pedidoId, 'confirmado');
  }
  if (para === 'pronto' && p.etapa === 'preparo' && p.canal === 'retirada') await registrarAviso(trx, pedidoId, 'pronto');
  if (para === 'entrega') await registrarAviso(trx, pedidoId, 'saiu');
  // INT-004 (f): o cupom do cliente sai na Celark do caixa para ir junto com o pedido.
  if (para === 'entrega' && !opcoes.cupomAqui) await registrarCupom(trx, pedidoId, instante);
  await sincronizarPedido(trx, pedidoId, ator.id);
  await registrarAuditoria(trx, {
    autor_id: ator.id,
    acao: 'pedido.etapa',
    entidade: 'pedido',
    entidade_id: pedidoId,
    antes: { etapa: p.etapa, entregador: p.entregador_id },
    depois: { etapa: para, entregador, ...(opcoes.motivo && { motivo: opcoes.motivo }), ...(opcoes.novaTaxa && { novaTaxa: opcoes.novaTaxa }) },
  });
}

/** Recusar um pedido que aguarda confirmação. O número fica com ele (C-Q10). */
export async function recusarPedido(db: Db, ator: Ator, pedidoId: string, motivo: string): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_cancel')) throw semPermissao('Você não tem permissão para recusar pedidos');
  const m = texto.parse(motivo);
  await db.transaction().execute(async (trx) => {
    const p = await trx.selectFrom('pedido').select(['etapa', 'numero', 'comanda_id']).where('id', '=', pedidoId).forUpdate().executeTakeFirst();
    if (!p) throw naoEncontrado('Pedido');
    if (p.etapa !== 'aguardando') throw await jaDecidido(trx, pedidoId, p.numero);
    await trx.updateTable('pedido').set({ etapa: 'recusado', motivo_recusa: m, encerrado_em: new Date() }).where('id', '=', pedidoId).execute();
    // MES-001: a mesa aberta só pelo pedido do QR recusado volta a ficar livre.
    if (p.comanda_id) await fecharComandaVazia(trx, p.comanda_id);
    await trx.insertInto('pedido_evento').values({ pedido_id: pedidoId, autor_id: ator.id, evento: `Recusado: ${m}` }).execute();
    await registrarAviso(trx, pedidoId, 'recusado');
    await sincronizarPedido(trx, pedidoId, ator.id);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pedido.recusar', entidade: 'pedido', entidade_id: pedidoId, motivo: m, antes: { etapa: p.etapa }, depois: { etapa: 'recusado' } });
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

// ── Cancelamento, alteração e transferência ────────────────────────────────

/**
 * MES-001: dois aparelhos decidem o mesmo pedido aguardando; quem chega depois vê quem já
 * confirmou ou recusou, em vez de um erro de etapa.
 */
async function jaDecidido(trx: Kysely<Database>, pedidoId: string, numero: number): Promise<ErroDeRegra> {
  const e = await trx
    .selectFrom('pedido_evento')
    .leftJoin('pessoa', 'pessoa.id', 'pedido_evento.autor_id')
    .select(['pedido_evento.evento', 'pessoa.nome', 'pessoa.apelido'])
    .where('pedido_evento.pedido_id', '=', pedidoId)
    .where((eb) => eb.or([eb('pedido_evento.evento', '=', 'Confirmado e enviado para preparo'), eb('pedido_evento.evento', 'like', 'Recusado:%')]))
    .orderBy('pedido_evento.id', 'desc')
    .executeTakeFirst();
  const quem = e?.apelido ?? e?.nome ?? 'Alguém';
  const feito = e?.evento.startsWith('Recusado') ? 'recusou' : 'confirmou';
  return new ErroDeRegra('ja_decidido', e ? `${quem} já ${feito} o pedido #${numero}` : `O pedido #${numero} já não está aguardando confirmação`, 409);
}

const ABERTAS: EtapaPedido[] =['aguardando', 'preparo', 'pronto', 'entrega', 'concluido'];

/** REL-001: a venda já tinha entrado no faturamento (pedido concluído ou conta da mesa fechada)? */
async function jaFaturado(trx: Kysely<Database>, p: { concluido_em: Date | null; comanda_id: string | null }): Promise<boolean> {
  if (p.concluido_em) return true;
  if (!p.comanda_id) return false;
  const c = await trx.selectFrom('comanda').select('fechada_em').where('id', '=', p.comanda_id).executeTakeFirst();
  return !!c?.fechada_em;
}

/** Cancelamento depois da conclusão reduz o faturamento no dia do cancelamento, sem reescrever o dia original. */
async function ajustarFaturamento(trx: Kysely<Database>, pedidoId: string, valor: number, motivo: string, autorId: string): Promise<void> {
  if (valor > 0) await trx.insertInto('faturamento_ajuste').values({ pedido_id: pedidoId, valor_centavos: -valor, motivo, autor_id: autorId }).execute();
}

async function travarPedido(trx: Kysely<Database>, pedidoId: string) {
  const p = await trx.selectFrom('pedido').selectAll().where('id', '=', pedidoId).forUpdate().executeTakeFirst();
  if (!p) throw naoEncontrado('Pedido');
  return p;
}

/**
 * C-Q03 e FIN-001: remover um item ou reduzir a quantidade é cancelamento parcial, com
 * permissão e motivo. A linha não some: conta as unidades canceladas. Sem nada ativo,
 * o pedido inteiro fica cancelado. O estorno de pedido pago entra com os pagamentos (etapa 7).
 */
export async function cancelarItem(db: Db, ator: Ator, pedidoId: string, itemId: string, quantidade: number, motivo: string): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_cancel')) throw semPermissao('Você não tem permissão para cancelar');
  const m = texto.parse(motivo);
  const qtd = z.number().int().min(1).parse(quantidade);
  await db.transaction().execute(async (trx) => {
    const p = await travarPedido(trx, pedidoId);
    if (!ABERTAS.includes(p.etapa)) throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} já está encerrado`, 409);
    const item = await trx.selectFrom('pedido_item').selectAll().where('id', '=', itemId).where('pedido_id', '=', pedidoId).executeTakeFirst();
    if (!item) throw naoEncontrado('Item');
    const restante = item.quantidade - item.quantidade_cancelada;
    if (qtd > restante) throw new ErroDeRegra('quantidade_invalida', `Só ${restante} ${restante === 1 ? 'unidade ativa' : 'unidades ativas'} de ${item.descricao}`);
    await trx.updateTable('pedido_item').set({ quantidade_cancelada: item.quantidade_cancelada + qtd }).where('id', '=', itemId).execute();
    if (await jaFaturado(trx, p)) await ajustarFaturamento(trx, pedidoId, qtd * (item.unitario_centavos - item.desconto_centavos), `Cancelado ${qtd}x ${item.descricao}: ${m}`, ator.id);
    // Em etapas avançadas o cancelamento tem efeito na cozinha: fica destacado (C-Q03).
    const avancado = p.etapa !== 'aguardando' && p.etapa !== 'preparo';
    await trx
      .insertInto('pedido_evento')
      .values({ pedido_id: pedidoId, autor_id: ator.id, evento: `Cancelado ${qtd}x ${item.descricao}: ${m}${avancado ? ' (depois de pronto)' : ''}` })
      .execute();
    const ativos = await trx
      .selectFrom('pedido_item')
      .select((eb) => eb.fn.sum<number>(sql`quantidade - quantidade_cancelada`).as('n'))
      .where('pedido_id', '=', pedidoId)
      .executeTakeFirstOrThrow();
    if (Number(ativos.n) === 0) {
      // Sem item, a taxa de entrega também sai do faturamento.
      if (p.taxa_entrega_centavos + p.taxa_nova_tentativa_centavos && (await jaFaturado(trx, p))) await ajustarFaturamento(trx, pedidoId, p.taxa_entrega_centavos + p.taxa_nova_tentativa_centavos, `Pedido cancelado: ${m}`, ator.id);
      await trx.updateTable('pedido').set({ etapa: 'cancelado', motivo_cancelamento: m, encerrado_em: new Date() }).where('id', '=', pedidoId).execute();
      await trx.insertInto('pedido_evento').values({ pedido_id: pedidoId, autor_id: ator.id, evento: 'Pedido cancelado: sem itens' }).execute();
    }
    // INT-003: a cozinha já recebeu a comanda; o cancelamento sai impresso para ela parar.
    if (p.etapa === 'preparo' || p.etapa === 'pronto') {
      if (!item.peso_gramas && item.vai_cozinha) await registrarComanda(trx, pedidoId, 'cancelamento', { itens: [{ quantidade: qtd, descricao: item.descricao, observacao: null }], aviso: `Cancelado: ${m}` });
    }
    await registrarAviso(trx, pedidoId, Number(ativos.n) === 0 ? 'cancelado' : 'alterado');
    await sincronizarPedido(trx, pedidoId, ator.id);
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'pedido.cancelar_item',
      entidade: 'pedido',
      entidade_id: pedidoId,
      motivo: m,
      antes: { item: itemId, quantidade_cancelada: item.quantidade_cancelada },
      depois: { item: itemId, quantidade_cancelada: item.quantidade_cancelada + qtd },
    });
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

/** FIN-001 e FIN-036: cancelar o pedido inteiro, com permissão e motivo. O número fica. */
export async function cancelarPedido(db: Db, ator: Ator, pedidoId: string, motivo: string): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_cancel')) throw semPermissao('Você não tem permissão para cancelar');
  const m = texto.parse(motivo);
  await db.transaction().execute(async (trx) => {
    const p = await travarPedido(trx, pedidoId);
    if (!ABERTAS.includes(p.etapa)) throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} já está encerrado`, 409);
    if (await jaFaturado(trx, p)) {
      const itensAtivos = await trx.selectFrom('pedido_item').select(['quantidade', 'quantidade_cancelada', 'unitario_centavos', 'desconto_centavos']).where('pedido_id', '=', pedidoId).execute();
      const valor = itensAtivos.reduce((t, i) => t + (i.quantidade - i.quantidade_cancelada) * (i.unitario_centavos - i.desconto_centavos), 0) + p.taxa_entrega_centavos;
      await ajustarFaturamento(trx, pedidoId, valor, `Pedido cancelado: ${m}`, ator.id);
    }
    await trx.updateTable('pedido_item').set({ quantidade_cancelada: sql`quantidade` }).where('pedido_id', '=', pedidoId).execute();
    await trx.updateTable('pedido').set({ etapa: 'cancelado', motivo_cancelamento: m, encerrado_em: new Date() }).where('id', '=', pedidoId).execute();
    await trx.insertInto('pedido_evento').values({ pedido_id: pedidoId, autor_id: ator.id, evento: `Cancelado: ${m}` }).execute();
    if (p.etapa === 'preparo' || p.etapa === 'pronto') {
      const itens = await trx.selectFrom('pedido_item').select(['quantidade', 'descricao']).where('pedido_id', '=', pedidoId).where('peso_gramas', 'is', null).where('vai_cozinha', '=', true).orderBy('ordem').execute();
      await registrarComanda(trx, pedidoId, 'cancelamento', { itens: itens.map((i) => ({ quantidade: i.quantidade, descricao: i.descricao, observacao: null })), aviso: `Pedido inteiro cancelado: ${m}` });
    }
    await registrarAviso(trx, pedidoId, 'cancelado');
    await sincronizarPedido(trx, pedidoId, ator.id);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pedido.cancelar', entidade: 'pedido', entidade_id: pedidoId, motivo: m, antes: { etapa: p.etapa }, depois: { etapa: 'cancelado' } });
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

/** A mesma regra do lançamento, considerando apenas as quantidades que continuam no pedido. */
export async function balcaoSemPreparo(trx: Kysely<Database>, pedidoId: string) {
  const itens = await trx.selectFrom('pedido_item').select(['peso_gramas', 'vai_cozinha'])
    .where('pedido_id', '=', pedidoId).whereRef('quantidade', '>', 'quantidade_cancelada').execute();
  return itens.length > 0 && itens.every((i) => i.peso_gramas || !i.vai_cozinha);
}

/**
 * FIN-037: acrescentar itens a um pedido de balcão, retirada ou delivery, em qualquer etapa,
 * sem avaliação prévia. Depois de pronto ou despachado, a mudança fica destacada (FIN-038).
 * Na mesa, acrescentar é um pedido novo na mesma comanda (D-10): use `criarPedido`.
 */
export async function acrescentarItens(db: Db, ator: Ator, pedidoId: string, itens: NovoPedido['itens'], instante = new Date()): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_criar')) throw semPermissao();
  const atual = await db.selectFrom('pedido').select(['canal', 'etapa', 'numero']).where('id', '=', pedidoId).executeTakeFirst();
  if (!atual) throw naoEncontrado('Pedido');
  if (atual.canal === 'salao') throw new ErroDeRegra('use_a_comanda', 'Na mesa, os itens novos entram como outro pedido da comanda');
  const validados = novoPedidoSchema.parse({ canal: atual.canal, clienteNome: 'x', endereco: 'x', pagamentoCombinado: atual.canal === 'delivery' ? 'x' : undefined, itens }).itens;
  if (validados.some((i) => i.desconto) && !pode(ator, 'ped_desc')) throw semPermissao('Você não tem permissão para dar desconto');
  const linhas = await calcularLinhas(db, ator, atual.canal, validados, instante);
  await db.transaction().execute(async (trx) => {
    const p = await travarPedido(trx, pedidoId);
    if (!ABERTAS.includes(p.etapa) || p.etapa === 'concluido') throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} já está encerrado`, 409);
    const voltaAoPreparo = p.canal === 'balcao' && p.etapa === 'pronto' &&
      linhas.some((l) => !l.peso_gramas && l.vai_cozinha !== false) && await balcaoSemPreparo(trx, pedidoId);
    const { max } = await trx.selectFrom('pedido_item').select((eb) => eb.fn.max('ordem').as('max')).where('pedido_id', '=', pedidoId).executeTakeFirstOrThrow();
    await trx.insertInto('pedido_item').values(linhas.map((l, i) => ({ ...l, ordem: Number(max ?? -1) + 1 + i, pedido_id: pedidoId }))).execute();
    if (voltaAoPreparo) await mudarEtapaEm(trx, ator, pedidoId, 'preparo', {}, instante);
    const destacar = p.etapa === 'pronto' || p.etapa === 'entrega';
    if (destacar) await trx.updateTable('pedido').set({ alterado_em: instante }).where('id', '=', pedidoId).execute();
    const resumo = linhas.map((l) => `${l.quantidade}x ${l.descricao}`).join(', ');
    await trx
      .insertInto('pedido_evento')
      .values({ pedido_id: pedidoId, autor_id: ator.id, evento: `Acrescentado: ${resumo}${destacar ? (p.etapa === 'entrega' ? ' (com o entregador na rua)' : ' (depois de pronto)') : ''}` })
      .execute();
    if (p.etapa !== 'aguardando') {
      await registrarComanda(trx, pedidoId, 'acrescimo', { itens: linhas.filter((l) => !l.peso_gramas && l.vai_cozinha !== false).map((l) => ({ quantidade: l.quantidade, descricao: l.descricao, observacao: l.observacao ?? null })), aviso: 'Acréscimo ao pedido' }, instante);
    }
    await registrarAviso(trx, pedidoId, 'alterado');
    await sincronizarPedido(trx, pedidoId, ator.id);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pedido.acrescentar', entidade: 'pedido', entidade_id: pedidoId, antes: { etapa: p.etapa }, depois: { itens: validados } });
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

/**
 * EST-02, FIN-040 (INT-001): a taxa pela rota quando dá; à mão só quando o cálculo falha, ou para
 * liberar um endereço fora da área, sempre com o motivo.
 */
async function taxaDoEndereco(db: Kysely<Database>, endereco: string, informada: number | null | undefined, motivo: string | null | undefined, rota: CalculaRota | null, cidade?: string | null) {
  const r = await calcularTaxaEntrega(db, endereco, rota, cidade);
  if (r.tipo === 'rota') return { taxaCalculada: r.taxa, taxaManual: false, taxaMotivo: null, distancia: r.metros };
  if (r.tipo === 'fora_da_area') {
    const km = (r.metros / 1000).toFixed(1).replace('.', ',');
    if (informada == null || !motivo) throw new ErroDeRegra('fora_da_area', `O endereço fica a ${km} km, fora da área de entrega. Para entregar assim mesmo, informe a taxa e o motivo.`);
    return { taxaCalculada: informada, taxaManual: true, taxaMotivo: `Fora da área (${km} km): ${motivo}`, distancia: r.metros };
  }
  // CLI-004: outra cidade só segue com a taxa e o motivo, como o fora da área.
  if (r.tipo === 'fora_da_cidade') {
    if (informada == null || !motivo) throw new ErroDeRegra('fora_da_cidade', `Não entregamos em ${r.cidade}. Para entregar assim mesmo, informe a taxa e o motivo.`);
    return { taxaCalculada: informada, taxaManual: true, taxaMotivo: `Fora das cidades atendidas (${r.cidade}): ${motivo}`, distancia: null };
  }
  if (informada == null) throw new ErroDeRegra('taxa_obrigatoria', `${r.motivo}: informe a taxa de entrega`);
  return { taxaCalculada: informada, taxaManual: true, taxaMotivo: motivo ? `${r.motivo}: ${motivo}` : r.motivo, distancia: null };
}

export const enderecoSchema = z.object({
  endereco: texto,
  /** CLI-004: cidade do endereço em campos, para conferir as cidades atendidas. */
  cidade: opcional,
  /** Só quando a rota não calcula ou o endereço fica fora da área (FIN-040). */
  taxaEntregaCentavos: z.number().int().min(0).nullish(),
  taxaEntregaMotivo: opcional,
});

/**
 * FIN-039 (decisão de 03/12/2026): mudar o endereço do delivery recalcula a taxa pela rota. O
 * desconto na entrega continua (até a taxa nova); se o cliente já pagou, a diferença fica a cobrar
 * ou a devolver na conta. A remuneração do entregador segue a taxa calculada nova (C-Q04). Com o
 * pedido pronto ou na rua, a mudança fica destacada (FIN-038).
 */
export async function alterarEndereco(db: Db, ator: Ator, pedidoId: string, entrada: z.input<typeof enderecoSchema>, instante = new Date(), rota: CalculaRota | null = rotaDoAmbiente()): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_criar')) throw semPermissao();
  const d = enderecoSchema.parse(entrada);
  const atual = await db.selectFrom('pedido').select(['canal', 'numero']).where('id', '=', pedidoId).executeTakeFirst();
  if (!atual) throw naoEncontrado('Pedido');
  if (atual.canal !== 'delivery') throw new ErroDeRegra('dados_invalidos', 'Só delivery tem endereço de entrega');
  const nova = await taxaDoEndereco(db, d.endereco, d.taxaEntregaCentavos, d.taxaEntregaMotivo, rota, d.cidade);
  await db.transaction().execute(async (trx) => {
    const p = await travarPedido(trx, pedidoId);
    if (!ABERTAS.includes(p.etapa) || p.etapa === 'concluido') throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} já está encerrado`, 409);
    const desconto = Math.min(p.taxa_calculada_centavos - p.taxa_entrega_centavos, nova.taxaCalculada);
    const destacar = p.etapa === 'pronto' || p.etapa === 'entrega';
    await trx
      .updateTable('pedido')
      .set({
        endereco: d.endereco,
        taxa_calculada_centavos: nova.taxaCalculada,
        taxa_entrega_centavos: nova.taxaCalculada - desconto,
        taxa_entrega_manual: nova.taxaManual,
        taxa_entrega_motivo: nova.taxaMotivo,
        distancia_metros: nova.distancia,
        ...(destacar && { alterado_em: instante }),
      })
      .where('id', '=', pedidoId)
      .execute();
    const antes = p.taxa_entrega_centavos;
    const depois = nova.taxaCalculada - desconto;
    const taxa = antes === depois ? 'taxa igual' : `taxa de ${(antes / 100).toFixed(2).replace('.', ',')} para ${(depois / 100).toFixed(2).replace('.', ',')}`;
    await trx
      .insertInto('pedido_evento')
      .values({ pedido_id: pedidoId, autor_id: ator.id, evento: `Endereço alterado para ${d.endereco} (${taxa})${p.etapa === 'entrega' ? ' com o entregador na rua' : ''}` })
      .execute();
    if (p.cliente_telefone) await clienteDoDelivery(trx, ator, p.cliente_telefone, p.cliente_nome, d.endereco);
    await registrarAviso(trx, pedidoId, 'alterado');
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'pedido.alterar_endereco',
      entidade: 'pedido',
      entidade_id: pedidoId,
      antes: { endereco: p.endereco, taxaCalculada: p.taxa_calculada_centavos, taxaEntrega: antes },
      depois: { endereco: d.endereco, taxaCalculada: nova.taxaCalculada, taxaEntrega: depois, manual: nova.taxaManual, motivo: nova.taxaMotivo },
    });
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

const NOME_DO_CANAL: Record<Canal, string> = { salao: 'mesa', balcao: 'balcão', retirada: 'retirada', delivery: 'delivery' };
const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');

export const trocaDeCanalSchema = z
  .object({
    canal: z.enum(['balcao', 'retirada', 'delivery']),
    clienteNome: opcional,
    clienteTelefone: opcional,
    endereco: opcional,
    enderecoCidade: opcional,
    /** Só quando a rota não calcula ou o endereço fica fora da área (FIN-040). */
    taxaEntregaCentavos: z.number().int().min(0).nullish(),
    taxaEntregaMotivo: opcional,
  })
  .refine((d) => d.canal !== 'delivery' || (d.clienteNome && d.endereco), { message: 'Delivery precisa do nome do cliente e do endereço', path: ['endereco'] });

/**
 * PED-002 (a): balcão, retirada e delivery trocam entre si até o pedido sair para entrega. Os itens
 * mantêm o preço; a taxa de serviço passa a ser a do canal novo; virar delivery calcula a taxa pela
 * rota, deixar de ser tira endereço, taxa e entregador. Se o cliente já pagou, a diferença fica a
 * cobrar ou a devolver na conta. Com o pedido na cozinha, ela recebe a mudança impressa.
 */
export async function trocarCanal(db: Db, ator: Ator, pedidoId: string, entrada: z.input<typeof trocaDeCanalSchema>, instante = new Date(), rota: CalculaRota | null = rotaDoAmbiente()): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_criar')) throw semPermissao();
  const d = trocaDeCanalSchema.parse(entrada);
  const atual = await db.selectFrom('pedido').select(['canal', 'numero', 'consumo_funcionario_id']).where('id', '=', pedidoId).executeTakeFirst();
  if (!atual) throw naoEncontrado('Pedido');
  if (atual.canal === 'salao') throw new ErroDeRegra('use_a_comanda', 'Pedido de mesa fica na comanda: use a transferência de mesa ou de item');
  if (atual.consumo_funcionario_id) throw new ErroDeRegra('dados_invalidos', 'Consumo de funcionário é sempre de balcão');
  if (atual.canal === d.canal) throw new ErroDeRegra('dados_invalidos', `O pedido já é de ${NOME_DO_CANAL[d.canal]}`);
  const nova = d.canal === 'delivery' && d.endereco ? await taxaDoEndereco(db, d.endereco, d.taxaEntregaCentavos, d.taxaEntregaMotivo, rota, d.enderecoCidade) : null;
  const servico = await servicoDoCanal(db, d.canal);
  await db.transaction().execute(async (trx) => {
    const p = await travarPedido(trx, pedidoId);
    if (p.etapa === 'entrega') throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} está na rua: marque antes que voltou sem entregar`, 409);
    if (!['aguardando', 'preparo', 'pronto'].includes(p.etapa)) throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} já está encerrado`, 409);
    const itens = await trx.selectFrom('pedido_item').select('variacoes').where('pedido_id', '=', pedidoId)
      .whereRef('quantidade', '>', 'quantidade_cancelada').execute();
    const ids = itens.flatMap(i => i.variacoes);
    if (ids.length) {
      const opcoes = await trx.selectFrom('variacao').select('canais_venda').where('id', 'in', ids).execute();
      if (opcoes.some(v => !v.canais_venda.includes(d.canal)))
        throw new ErroDeRegra('canal_indisponivel', 'Há itens que não podem ser vendidos na nova modalidade.', 409);
    }
    const nome = d.clienteNome ?? p.cliente_nome;
    const telefone = d.clienteTelefone ?? p.cliente_telefone;
    const clienteId = nova ? await clienteDoDelivery(trx, ator, telefone, nome, d.endereco) : p.cliente_id;
    const naCozinha = p.etapa === 'preparo' || p.etapa === 'pronto';
    await trx
      .updateTable('pedido')
      .set({
        canal: d.canal,
        cliente_nome: nome,
        cliente_telefone: telefone,
        cliente_id: clienteId,
        endereco: nova ? d.endereco : null,
        taxa_calculada_centavos: nova?.taxaCalculada ?? 0,
        taxa_entrega_centavos: nova?.taxaCalculada ?? 0,
        taxa_nova_tentativa_centavos: 0,
        taxa_entrega_manual: nova?.taxaManual ?? false,
        taxa_entrega_motivo: nova?.taxaMotivo ?? null,
        distancia_metros: nova?.distancia ?? null,
        desconto_entrega_motivo: null,
        desconto_entrega_por: null,
        entregador_id: null,
        servico_centesimos: servico,
        ...(naCozinha && { alterado_em: instante }),
      })
      .where('id', '=', pedidoId)
      .execute();
    const detalhe = nova
      ? `, entrega em ${d.endereco ?? ''} com taxa de ${reais(nova.taxaCalculada)}`
      : p.canal === 'delivery' && p.taxa_entrega_centavos
        ? `, sem a taxa de entrega de ${reais(p.taxa_entrega_centavos)}`
        : '';
    const evento = `Tipo trocado de ${NOME_DO_CANAL[p.canal]} para ${NOME_DO_CANAL[d.canal]}${detalhe}`;
    await trx.insertInto('pedido_evento').values({ pedido_id: pedidoId, autor_id: ator.id, evento }).execute();
    if (naCozinha) await registrarComanda(trx, pedidoId, 'alteracao', { aviso: `Agora é ${NOME_DO_CANAL[d.canal]} (era ${NOME_DO_CANAL[p.canal]})` }, instante);
    await registrarAviso(trx, pedidoId, 'alterado');
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'pedido.trocar_canal',
      entidade: 'pedido',
      entidade_id: pedidoId,
      antes: { canal: p.canal, endereco: p.endereco, taxaEntrega: p.taxa_entrega_centavos, servico: p.servico_centesimos },
      depois: { canal: d.canal, endereco: nova ? d.endereco : null, taxaEntrega: nova?.taxaCalculada ?? 0, servico },
    });
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

export const clienteDoPedidoSchema = z.object({
  clienteNome: opcional,
  clienteTelefone: opcional,
  /** Forma combinada de pagamento (ex.: "Dinheiro na entrega, troco para 100,00"); vazio tira. */
  pagamentoCombinado: z.string().trim().max(120).nullish(),
});

/** PED-002 (c): nome, telefone e a forma combinada de pagamento, com registro na linha do tempo. */
export async function alterarClienteDoPedido(db: Db, ator: Ator, pedidoId: string, entrada: z.input<typeof clienteDoPedidoSchema>): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_criar')) throw semPermissao();
  const d = clienteDoPedidoSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const p = await travarPedido(trx, pedidoId);
    if (!['aguardando', 'preparo', 'pronto', 'entrega'].includes(p.etapa)) throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} já está encerrado`, 409);
    if (p.canal === 'delivery' && d.clienteNome === null) throw new ErroDeRegra('dados_invalidos', 'Delivery precisa do nome do cliente');
    const depois = {
      cliente_nome: d.clienteNome === undefined ? p.cliente_nome : d.clienteNome,
      cliente_telefone: d.clienteTelefone === undefined ? p.cliente_telefone : d.clienteTelefone,
      pagamento_intencao: d.pagamentoCombinado === undefined ? p.pagamento_intencao : d.pagamentoCombinado || null,
    };
    const mudou: string[] = [];
    if (depois.cliente_nome !== p.cliente_nome) mudou.push(`nome para ${depois.cliente_nome ?? 'sem nome'}`);
    if (depois.cliente_telefone !== p.cliente_telefone) mudou.push(`telefone para ${depois.cliente_telefone ?? 'sem telefone'}`);
    if (depois.pagamento_intencao !== p.pagamento_intencao) mudou.push(`pagamento combinado para ${depois.pagamento_intencao ?? 'nenhum'}`);
    if (!mudou.length) return;
    const clienteId = p.canal === 'delivery' && depois.cliente_telefone !== p.cliente_telefone ? await clienteDoDelivery(trx, ator, depois.cliente_telefone, depois.cliente_nome, p.endereco) : p.cliente_id;
    await trx.updateTable('pedido').set({ ...depois, cliente_id: clienteId }).where('id', '=', pedidoId).execute();
    await trx.insertInto('pedido_evento').values({ pedido_id: pedidoId, autor_id: ator.id, evento: `Alterado: ${mudou.join('; ')}` }).execute();
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'pedido.alterar_cliente',
      entidade: 'pedido',
      entidade_id: pedidoId,
      antes: { nome: p.cliente_nome, telefone: p.cliente_telefone, pagamento: p.pagamento_intencao },
      depois: { nome: depois.cliente_nome, telefone: depois.cliente_telefone, pagamento: depois.pagamento_intencao },
    });
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

/**
 * PED-002 (b): trocar a observação de um item já lançado. Com o pedido na cozinha, ela recebe a
 * alteração impressa; prato pesado não vai para a cozinha.
 */
export async function alterarObservacao(db: Db, ator: Ator, pedidoId: string, itemId: string, observacao: string | null, instante = new Date()): Promise<PedidoDetalhe> {
  if (!pode(ator, 'ped_criar')) throw semPermissao();
  const obs = z.string().trim().max(200).nullish().parse(observacao) || null;
  await db.transaction().execute(async (trx) => {
    const p = await travarPedido(trx, pedidoId);
    if (!['aguardando', 'preparo', 'pronto', 'entrega'].includes(p.etapa)) throw new ErroDeRegra('etapa_invalida', `O pedido #${p.numero} já está encerrado`, 409);
    const item = await trx.selectFrom('pedido_item').selectAll().where('id', '=', itemId).where('pedido_id', '=', pedidoId).executeTakeFirst();
    if (!item) throw naoEncontrado('Item');
    if (item.observacao === obs) return;
    const ativos = item.quantidade - item.quantidade_cancelada;
    if (!ativos) throw new ErroDeRegra('quantidade_invalida', `${item.descricao} já foi cancelado`);
    await trx.updateTable('pedido_item').set({ observacao: obs }).where('id', '=', itemId).execute();
    const destacar = p.etapa !== 'aguardando';
    if (destacar) await trx.updateTable('pedido').set({ alterado_em: instante }).where('id', '=', pedidoId).execute();
    await trx
      .insertInto('pedido_evento')
      .values({ pedido_id: pedidoId, autor_id: ator.id, evento: `Observação de ${item.descricao}: ${obs ?? 'retirada'}${item.observacao ? ` (era "${item.observacao}")` : ''}` })
      .execute();
    if ((p.etapa === 'preparo' || p.etapa === 'pronto') && !item.peso_gramas && item.vai_cozinha) {
      await registrarComanda(trx, pedidoId, 'alteracao', { itens: [{ quantidade: ativos, descricao: item.descricao, observacao: obs }], aviso: obs ? 'Observação nova' : 'Observação retirada' }, instante);
    }
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pedido.alterar_observacao', entidade: 'pedido', entidade_id: pedidoId, antes: { item: itemId, observacao: item.observacao }, depois: { item: itemId, observacao: obs } });
  });
  avisarPedidos();
  return buscarPedido(db, pedidoId);
}

export async function calcularLinhas(db: Db, ator: Ator | null, canal: Canal, itens: z.output<typeof novoPedidoSchema>['itens'], instante: Date) {
  const linhas: Array<Omit<Insertable<PedidoItemTable>, 'pedido_id' | 'ordem'>> = [];
  for (const i of itens) {
    const c = await calcularItem(db, { canal, sabores: i.sabores, tamanhoId: i.tamanhoId, variacaoId: i.variacaoId, complementos: i.complementos }, instante, ator === null);
    // Comida por peso (decisões de 04/12/2026): peso digitado × preço do quilo, ao centavo mais próximo; um prato por linha.
    if (c.porPeso && !i.pesoGramas) throw new ErroDeRegra('peso_obrigatorio', `${c.descricao}: informe o peso`);
    if (!c.porPeso && i.pesoGramas) throw new ErroDeRegra('peso_invalido', `${c.descricao} não é vendido por peso`);
    if (c.porPeso && (i.quantidade !== 1 || i.complementos.length)) throw new ErroDeRegra('peso_invalido', 'Cada pesagem entra como um item, sem adicionais');
    const unitario = c.porPeso && i.pesoGramas ? Math.round((c.unitario * i.pesoGramas) / 1000) : c.unitario;
    const final = i.desconto
      ? aplicarDescontoManual(unitario, i.desconto.tipo === 'valor' ? { tipo: 'valor', centavos: i.desconto.valor } : { tipo: 'percentual', centesimos: i.desconto.valor })
      : unitario;
    linhas.push({
      quantidade: i.quantidade,
      descricao: c.porPeso && i.pesoGramas ? `${c.descricao}, ${kg(i.pesoGramas)}` : c.descricao,
      variacoes: c.variacoes,
      complementos: i.complementos,
      unitario_centavos: unitario,
      promocoes: JSON.stringify(c.sabores.flatMap((s) => (s.promocao ? [s.promocao] : []))),
      desconto_centavos: unitario - final,
      desconto_motivo: i.desconto?.motivo ?? null,
      desconto_por: i.desconto && ator ? ator.id : null,
      observacao: i.observacao,
      // C-12: o produto de um sabor só liga a venda ao estoque.
      produto_id: i.sabores.length === 1 ? (i.sabores[0] ?? null) : null,
      peso_gramas: c.porPeso ? (i.pesoGramas ?? null) : null,
      vai_cozinha: c.vaiCozinha,
    });
  }
  return linhas;
}

/** "0,532 kg" */
const kg = (gramas: number) => `${(gramas / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kg`;

export const soDigitos = (t: string | null | undefined) => (t ? t.replace(/\D/g, '') || null : null);

/**
 * CLI-006: o telefone sempre no mesmo formato, DDD e número, para o mesmo cliente ser achado em
 * qualquer canal: sai o +55 e o 0 da frente, e o celular antigo sem o 9 (8 números começando
 * de 6 a 9) ganha o 9. Telefone fixo (começa de 2 a 5) fica como está.
 */
export function normalizarTelefone(t: string | null | undefined): string | null {
  let d = soDigitos(t);
  if (!d) return null;
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if ((d.length === 11 || d.length === 12) && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10 && /[6-9]/.test(d[2] ?? '')) d = `${d.slice(0, 2)}9${d.slice(2)}`;
  return d;
}

/** CLI-006: guarda o endereço na ficha, se ainda não estiver lá; o primeiro vira o preferido. */
export async function guardarEnderecoNaFicha(trx: Kysely<Database>, clienteId: string, endereco: string, rotulo?: string | null): Promise<void> {
  const mesmo = await trx
    .selectFrom('cliente_endereco')
    .select('id')
    .where('cliente_id', '=', clienteId)
    .where('ativo', '=', true)
    .where(sql<boolean>`lower(trim(endereco)) = lower(trim(${endereco}))`)
    .executeTakeFirst();
  if (mesmo) return;
  const tem = await trx.selectFrom('cliente_endereco').select('id').where('cliente_id', '=', clienteId).where('ativo', '=', true).executeTakeFirst();
  await trx.insertInto('cliente_endereco').values({ cliente_id: clienteId, rotulo: rotulo ?? (tem ? 'Outro' : 'Casa'), endereco: endereco.trim(), preferido: !tem }).execute();
}

/** Cliente ativo com este telefone (só dígitos), se houver. */
async function clienteDoDelivery(trx: Kysely<Database>, ator: Ator, telefone: string | null | undefined, nome: string | null | undefined, endereco: string | null | undefined, rotulo?: string | null): Promise<string | null> {
  const t = normalizarTelefone(telefone);
  if (!t || t.length < 10 || !nome) return clientePeloTelefone(trx, telefone);
  let id = await clientePeloTelefone(trx, t);
  if (!id) {
    id = (await trx.insertInto('cliente').values({ nome, telefone: t, criado_por: ator.id }).returning('id').executeTakeFirstOrThrow()).id;
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'cliente.criar', entidade: 'cliente', entidade_id: id, motivo: 'Cadastrado no pedido de delivery', depois: { nome, telefone: t } });
  }
  if (endereco) await guardarEnderecoNaFicha(trx, id, endereco, rotulo);
  return id;
}

export async function clientePeloTelefone(db: Kysely<Database>, telefone: string | null | undefined): Promise<string | null> {
  const t = normalizarTelefone(telefone);
  if (!t) return null;
  const c = await db.selectFrom('cliente').select('id').where('telefone', '=', t).where('ativo', '=', true).orderBy('criado_em').executeTakeFirst();
  return c?.id ?? null;
}

/** CLI-003: o cliente deste telefone está bloqueado? Devolve nome e motivo, ou null. */
export async function bloqueioDoTelefone(db: Kysely<Database>, telefone: string | null | undefined): Promise<{ nome: string; motivo: string } | null> {
  const t = normalizarTelefone(telefone);
  if (!t) return null;
  const c = await db.selectFrom('cliente').select(['nome', 'bloqueio_motivo']).where('telefone', '=', t).where('ativo', '=', true).where('bloqueado_em', 'is not', null).executeTakeFirst();
  return c ? { nome: c.nome, motivo: c.bloqueio_motivo ?? '' } : null;
}

/** FIN-068: percentual da taxa de serviço se estiver ligada para o canal; senão zero. */
export async function servicoDoCanal(db: Kysely<Database>, canal: Canal): Promise<number> {
  const canais = await parametro<Canal[]>(db, 'servico_canais', ['salao']);
  return canais.includes(canal) ? await parametro(db, 'servico_percentual_centesimos', 1000) : 0;
}

/** A comanda aberta da mesa, ou uma nova; sem ator quando quem abre é o cliente pelo QR (MES-001). */
export async function comandaAberta(trx: Kysely<Database>, mesa: number, ator: Ator | null): Promise<string> {
  const servico = await servicoDoCanal(trx, 'salao');
  await trx.insertInto('comanda').values({ mesa, aberta_por: ator?.id ?? null, servico_centesimos: servico }).onConflict((oc) => oc.column('mesa').where('fechada_em', 'is', null).doNothing()).execute();
  const { id } = await trx.selectFrom('comanda').select('id').where('mesa', '=', mesa).where('fechada_em', 'is', null).executeTakeFirstOrThrow();
  // MES-002: pedido novo na mesa desfaz o "pediu a conta".
  await trx.updateTable('comanda').set({ conta_pedida_em: null, conta_pedida_por: null }).where('id', '=', id).where('conta_pedida_em', 'is not', null).execute();
  return id;
}

/** Fecha a comanda que ficou sem pedido válido, sem pagamento e sem devolução (MES-001). */
async function fecharComandaVazia(trx: Kysely<Database>, comandaId: string): Promise<void> {
  const vivo = await trx.selectFrom('pedido').select('id').where('comanda_id', '=', comandaId).where('etapa', 'not in', ['recusado', 'cancelado']).executeTakeFirst();
  const pago = await trx.selectFrom('pagamento').select('id').where('comanda_id', '=', comandaId).executeTakeFirst();
  const devolucao = await trx.selectFrom('devolucao').select('id').where('comanda_id', '=', comandaId).executeTakeFirst();
  if (!vivo && !pago && !devolucao) await trx.updateTable('comanda').set({ fechada_em: new Date() }).where('id', '=', comandaId).where('fechada_em', 'is', null).execute();
}

/**
 * D-10: os clientes mudaram de mesa. Os pedidos da comanda passam para a comanda da outra
 * mesa (aberta ou criada agora) e a comanda antiga fecha sem pagamento, porque ficou vazia.
 * Autorizado (`ped_cancel`) e auditado.
 */
export async function transferirMesa(db: Db, ator: Ator, deMesa: number, paraMesa: number, motivo: string) {
  if (!pode(ator, 'ped_cancel')) throw semPermissao('Você não tem permissão para transferir');
  const m = texto.parse(motivo);
  if (deMesa === paraMesa) throw new ErroDeRegra('mesa_invalida', 'Escolha outra mesa');
  const quantidade = await parametro(db, 'mesas_quantidade', 12);
  if (paraMesa < 1 || paraMesa > quantidade) throw new ErroDeRegra('mesa_invalida', `O salão tem ${quantidade} mesas`);
  await db.transaction().execute(async (trx) => {
    const origem = await trx.selectFrom('comanda').selectAll().where('mesa', '=', deMesa).where('fechada_em', 'is', null).forUpdate().executeTakeFirst();
    if (!origem) throw new ErroDeRegra('mesa_livre', `A mesa ${deMesa} não tem comanda aberta`);
    const destino = await comandaAberta(trx, paraMesa, ator);
    const pedidos = await trx.selectFrom('pedido').select('id').where('comanda_id', '=', origem.id).execute();
    // O que já foi pago ou pedido de devolução vai junto com os pedidos.
    await trx.updateTable('pagamento').set({ comanda_id: destino }).where('comanda_id', '=', origem.id).execute();
    await trx.updateTable('devolucao').set({ comanda_id: destino }).where('comanda_id', '=', origem.id).execute();
    if (pedidos.length) {
      await trx.updateTable('pedido').set({ comanda_id: destino, mesa: paraMesa }).where('comanda_id', '=', origem.id).execute();
      await trx
        .insertInto('pedido_evento')
        .values(pedidos.map((p) => ({ pedido_id: p.id, autor_id: ator.id, evento: `Transferido da mesa ${deMesa} para a mesa ${paraMesa}: ${m}` })))
        .execute();
      // INT-003: só os que a cozinha ainda está fazendo precisam do aviso.
      const naCozinha = await trx.selectFrom('pedido').select('id').where('comanda_id', '=', destino).where('etapa', 'in', ['preparo', 'pronto']).where('id', 'in', pedidos.map((p) => p.id)).execute();
      for (const p of naCozinha) await registrarComanda(trx, p.id, 'mudanca_mesa', { aviso: `Mudou da mesa ${deMesa} para a mesa ${paraMesa}` });
    }
    await trx.updateTable('comanda').set({ fechada_em: new Date() }).where('id', '=', origem.id).execute();
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'comanda.transferir',
      entidade: 'comanda',
      entidade_id: origem.id,
      motivo: m,
      antes: { mesa: deMesa, comanda: origem.id },
      depois: { mesa: paraMesa, comanda: destino, pedidos: pedidos.map((p) => p.id) },
    });
  });
  avisarPedidos();
  return mesas(db);
}

/**
 * D-10: passar unidades de um item para outra mesa. O item sai do pedido de origem como
 * cancelamento com o motivo da transferência e entra num pedido novo da outra comanda,
 * pelo mesmo preço (não é venda nova).
 */
export async function transferirItem(db: Db, ator: Ator, pedidoId: string, itemId: string, quantidade: number, paraMesa: number) {
  if (!pode(ator, 'ped_cancel')) throw semPermissao('Você não tem permissão para transferir');
  const qtd = z.number().int().min(1).parse(quantidade);
  const total = await parametro(db, 'mesas_quantidade', 12);
  if (paraMesa < 1 || paraMesa > total) throw new ErroDeRegra('mesa_invalida', `O salão tem ${total} mesas`);
  const novoId = await db.transaction().execute(async (trx) => {
    const p = await travarPedido(trx, pedidoId);
    if (p.canal !== 'salao' || !ABERTAS.includes(p.etapa)) throw new ErroDeRegra('etapa_invalida', 'Só itens de mesa com a comanda aberta são transferidos', 409);
    if (p.mesa === paraMesa) throw new ErroDeRegra('mesa_invalida', 'Escolha outra mesa');
    const item = await trx.selectFrom('pedido_item').selectAll().where('id', '=', itemId).where('pedido_id', '=', pedidoId).executeTakeFirst();
    if (!item) throw naoEncontrado('Item');
    if (qtd > item.quantidade - item.quantidade_cancelada) throw new ErroDeRegra('quantidade_invalida', 'Quantidade maior que a do item');
    const { valor: numero } = await trx
      .updateTable('contador')
      .set((eb) => ({ valor: eb('valor', '+', 1) }))
      .where('nome', '=', 'pedido')
      .returning('valor')
      .executeTakeFirstOrThrow();
    const comanda = await comandaAberta(trx, paraMesa, ator);
    const { id } = await trx
      .insertInto('pedido')
      .values({ numero, canal: 'salao', comanda_id: comanda, mesa: paraMesa, etapa: p.etapa === 'aguardando' ? 'preparo' : p.etapa, criado_por: ator.id, preparo_em: p.preparo_em, pronto_em: p.pronto_em, encerrado_em: p.encerrado_em })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .insertInto('pedido_item')
      .values({
        pedido_id: id,
        ordem: 0,
        quantidade: qtd,
        descricao: item.descricao,
        variacoes: item.variacoes,
        complementos: item.complementos,
        unitario_centavos: item.unitario_centavos,
        promocoes: JSON.stringify(item.promocoes),
        desconto_centavos: item.desconto_centavos,
        desconto_motivo: item.desconto_motivo,
        desconto_por: item.desconto_por,
        observacao: item.observacao,
        produto_id: item.produto_id,
        peso_gramas: item.peso_gramas,
        vai_cozinha: item.vai_cozinha,
      })
      .execute();
    await trx.updateTable('pedido_item').set({ quantidade_cancelada: item.quantidade_cancelada + qtd }).where('id', '=', itemId).execute();
    const texto_ = `${qtd}x ${item.descricao}`;
    await trx.insertInto('pedido_evento').values([
      { pedido_id: pedidoId, autor_id: ator.id, evento: `Transferido ${texto_} para a mesa ${paraMesa} (#${numero})` },
      { pedido_id: id, autor_id: ator.id, evento: `Recebido da mesa ${p.mesa} (#${p.numero}): ${texto_}` },
    ]).execute();
    if (p.etapa === 'preparo' || p.etapa === 'pronto') {
      await registrarComanda(trx, id, 'mudanca_mesa', { itens: [{ quantidade: qtd, descricao: item.descricao, observacao: item.observacao }], aviso: `Da mesa ${p.mesa} (#${p.numero}) para a mesa ${paraMesa}` });
    }
    await sincronizarPedido(trx, pedidoId, ator.id);
    await sincronizarPedido(trx, id, ator.id);
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pedido.transferir_item', entidade: 'pedido', entidade_id: pedidoId, depois: { item: itemId, quantidade: qtd, paraMesa, novoPedido: id } });
    return id;
  });
  avisarPedidos();
  return buscarPedido(db, novoId);
}
