import type { Kysely } from 'kysely';
import { z } from 'zod';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Db } from '../db/index.ts';
import type { Canal, Database, DestinoPagamento, EtapaPedido, MeioPagamento } from '../db/schema.ts';
import { ErroDeRegra, existe, naoEncontrado, semPermissao } from '../erros.ts';
import { avisarPedidos } from '../pedidos/avisos.ts';
import { saldoDeFiado } from '../clientes/clientes.ts';
import { balcaoSemPreparo, buscarPedido, mudarEtapaEm, parametro, type PedidoDetalhe } from '../pedidos/pedidos.ts';
import { alocarProporcional, COM_SALDO, somar, taxaDeServico, valorDoDesconto, zerados, type ComponenteComSaldo, type Componentes } from './alocacao.ts';

const texto = z.string().trim().min(1);

export const MEIOS = ['dinheiro', 'pix', 'credito', 'debito', 'vale'] as const;

/** Seção 5.2: para onde cada meio pode ir. */
const DESTINOS: Record<MeioPagamento, DestinoPagamento[]> = {
  dinheiro: ['caixa', 'entregador'],
  pix: ['conta', 'maquininha', 'entregador'],
  credito: ['maquininha'],
  debito: ['maquininha'],
  vale: ['maquininha'],
};

/** FIN-051: mesmo meio e mesmo valor na mesma conta dentro deste intervalo pede confirmação. */
const JANELA_SEMELHANTE_MS = 10 * 60_000;

export type RefConta = { tipo: 'comanda' | 'pedido'; id: string };

export interface PagamentoDaConta {
  id: string;
  meio: MeioPagamento;
  destino: DestinoPagamento;
  valor: number;
  componentes: Componentes;
  recebido: number | null;
  troco: number;
  autor: string;
  ocorridoEm: Date;
  lancadoDepois: boolean;
  /** Já corrigido por uma reversão. */
  revertido: boolean;
  reverteId: string | null;
  motivo: string | null;
}

export interface DevolucaoDaConta {
  id: string;
  valor: number;
  meio: MeioPagamento;
  motivo: string;
  pedidoPor: string;
  pedidoEm: Date;
  confirmadoPor: string | null;
  confirmadoEm: Date | null;
}

export interface Conta {
  ref: RefConta;
  /** "Mesa 7" ou "Pedido #1050". */
  titulo: string;
  canal: Canal;
  mesa: number | null;
  pedidos: Array<{ id: string; numero: number; etapa: EtapaPedido; total: number }>;
  itens: Array<{ pedido: number; descricao: string; quantidade: number; total: number; observacao: string | null }>;
  entregador: { id: string; nome: string } | null;
  servico: { centesimos: number; removido: { em: Date; por: string | null; motivo: string } | null };
  /**
   * PRC-005: desconto na conta toda, sobre os produtos. `valor` em centavos ou centésimos de ponto;
   * `centavos` é o que ele vale hoje (o % acompanha os itens lançados depois).
   */
  desconto: { tipo: 'valor' | 'percentual'; valor: number; centavos: number; motivo: string; por: string | null; em: Date } | null;
  /** Os produtos antes do desconto da conta; `devido.produtos` já vem com ele. */
  produtosBrutos: number;
  /** O que a conta cobra por componente; a gorjeta é o que já foi pago como gorjeta. */
  devido: Componentes;
  /** O pago por componente, já com o ajuste da taxa de serviço removida (FIN-063). */
  pago: Componentes;
  /**
   * FIN-063: serviço já pago numa conta cuja taxa foi removida, que passou a cobrir produtos e
   * entrega. Os pagamentos guardam a composição original; o ajuste só existe na conta.
   */
  ajusteServico: number;
  /** Devido − pago por componente; negativo quando pago a mais (FIN-063). */
  saldo: Record<ComponenteComSaldo, number>;
  total: number;
  totalPago: number;
  devolvido: number;
  /** Saldo convertido em conta a receber (fiado, FIN-005): não é pagamento. */
  fiado: number;
  /** Quanto ainda falta receber. */
  falta: number;
  /** Pago acima do total, ainda sem devolução pedida (FIN-063, FIN-016). */
  aDevolver: number;
  pagamentos: PagamentoDaConta[];
  devolucoes: DevolucaoDaConta[];
  /** A comanda fechada; o pedido avulso nunca "fecha", só fica quitado. */
  fechadaEm: Date | null;
}

const podeReceber = (ator: Ator) => pode(ator, 'ped_criar') || pode(ator, 'cx_proprio');

// ── Leitura ────────────────────────────────────────────────────────────────

async function cabecalho(db: Kysely<Database>, ref: RefConta) {
  if (ref.tipo === 'comanda') {
    const c = await db
      .selectFrom('comanda')
      .leftJoin('pessoa', 'pessoa.id', 'comanda.servico_removido_por')
      .leftJoin('pessoa as dp', 'dp.id', 'comanda.desconto_por')
      .selectAll('comanda')
      .select(['pessoa.nome as removido_por_nome', 'dp.nome as desconto_por_nome'])
      .where('comanda.id', '=', ref.id)
      .executeTakeFirst();
    if (!c) throw naoEncontrado('Comanda');
    const ids = await db.selectFrom('pedido').select('id').where('comanda_id', '=', c.id).orderBy('numero').execute();
    return { titulo: `Mesa ${c.mesa}`, canal: 'salao' as Canal, mesa: c.mesa, linha: c, fechadaEm: c.fechada_em, pedidoIds: ids.map((p) => p.id) };
  }
  const p = await db
    .selectFrom('pedido')
    .leftJoin('pessoa', 'pessoa.id', 'pedido.servico_removido_por')
    .leftJoin('pessoa as dp', 'dp.id', 'pedido.desconto_por')
    .selectAll('pedido')
    .select(['pessoa.nome as removido_por_nome', 'dp.nome as desconto_por_nome'])
    .where('pedido.id', '=', ref.id)
    .executeTakeFirst();
  if (!p) throw naoEncontrado('Pedido');
  if (p.comanda_id) throw new ErroDeRegra('use_a_comanda', 'Pedido de mesa é pago na conta da comanda');
  return { titulo: `Pedido #${p.numero}`, canal: p.canal, mesa: null, linha: p, fechadaEm: null, pedidoIds: [p.id] };
}

export async function buscarConta(db: Kysely<Database>, ref: RefConta): Promise<Conta> {
  const h = await cabecalho(db, ref);
  const pedidos: PedidoDetalhe[] = await Promise.all(h.pedidoIds.map((id) => buscarPedido(db, id)));
  const filtro = ref.tipo === 'comanda' ? ('comanda_id' as const) : ('pedido_id' as const);
  const [pags, devs] = await Promise.all([
    db
      .selectFrom('pagamento')
      .innerJoin('pessoa', 'pessoa.id', 'pagamento.autor_id')
      .selectAll('pagamento')
      .select('pessoa.nome as autor')
      .where(filtro, '=', ref.id)
      .orderBy('ocorrido_em')
      .orderBy('lancado_em')
      .execute(),
    db
      .selectFrom('devolucao')
      .innerJoin('pessoa as pediu', 'pediu.id', 'devolucao.pedido_por')
      .leftJoin('pessoa as confirmou', 'confirmou.id', 'devolucao.confirmado_por')
      .selectAll('devolucao')
      .select(['pediu.nome as pedido_por_nome', 'confirmou.nome as confirmado_por_nome'])
      .where(filtro, '=', ref.id)
      .orderBy('devolucao.pedido_em')
      .execute(),
  ]);

  // MES-001: na mesa, o pedido feito pelo QR só entra na conta depois que a equipe confirma.
  const vivos = pedidos.filter((p) => p.etapa !== 'recusado' && p.etapa !== 'cancelado' && !(ref.tipo === 'comanda' && p.etapa === 'aguardando'));
  const produtosBrutos = vivos.reduce((t, p) => t + p.subtotal, 0);
  const entrega = vivos.reduce((t, p) => t + p.taxaEntrega, 0);
  const removido = h.linha.servico_removido_em
    ? { em: h.linha.servico_removido_em, por: h.linha.removido_por_nome, motivo: h.linha.servico_removido_motivo ?? '' }
    : null;
  // PRC-005: o desconto da conta sai dos produtos, e a taxa de serviço é sobre o que sobra (C-Q12).
  const l = h.linha;
  const desconto =
    l.desconto_tipo && l.desconto_valor && l.desconto_em
      ? { tipo: l.desconto_tipo, valor: l.desconto_valor, centavos: valorDoDesconto(produtosBrutos, { tipo: l.desconto_tipo, valor: l.desconto_valor }), motivo: l.desconto_motivo ?? '', por: l.desconto_por_nome, em: l.desconto_em }
      : null;
  const produtos = produtosBrutos - (desconto?.centavos ?? 0);
  const servico = removido ? 0 : taxaDeServico(produtos, h.linha.servico_centesimos);

  const revertidos = new Set(pags.map((p) => p.reverte_id).filter(Boolean));
  const pagamentos: PagamentoDaConta[] = pags.map((p) => ({
    id: p.id,
    meio: p.meio,
    destino: p.destino,
    valor: p.valor_centavos,
    componentes: { produtos: p.produtos_centavos, entrega: p.entrega_centavos, servico: p.servico_centavos, gorjeta: p.gorjeta_centavos },
    recebido: p.recebido_centavos,
    troco: p.troco_centavos,
    autor: p.autor,
    ocorridoEm: p.ocorrido_em,
    lancadoDepois: p.lancado_depois,
    revertido: revertidos.has(p.id),
    reverteId: p.reverte_id,
    motivo: p.motivo,
  }));
  const pago = zerados();
  for (const p of pagamentos) for (const k of Object.keys(pago) as Array<keyof Componentes>) pago[k] += p.componentes[k];
  const devido: Componentes = { produtos, entrega, servico, gorjeta: pago.gorjeta };
  // FIN-063: com a taxa removida, o serviço já pago cobre o que falta de produtos e entrega; o que
  // sobrar continua como serviço pago a mais e vira valor a devolver.
  let ajusteServico = 0;
  if (removido && pago.servico > 0) {
    for (const k of ['produtos', 'entrega'] as const) {
      const m = Math.min(pago.servico, Math.max(0, devido[k] - pago[k]));
      pago[k] += m;
      pago.servico -= m;
      ajusteServico += m;
    }
  }
  const saldo = { produtos: produtos - pago.produtos, entrega: entrega - pago.entrega, servico: servico - pago.servico };

  const devolucoes: DevolucaoDaConta[] = devs.map((d) => ({
    id: d.id,
    valor: d.valor_centavos,
    meio: d.meio,
    motivo: d.motivo,
    pedidoPor: d.pedido_por_nome,
    pedidoEm: d.pedido_em,
    confirmadoPor: d.confirmado_por_nome,
    confirmadoEm: d.confirmado_em,
  }));
  const devolvido = devolucoes.filter((d) => d.confirmadoEm).reduce((t, d) => t + d.valor, 0);
  const pendentes = devolucoes.filter((d) => !d.confirmadoEm).reduce((t, d) => t + d.valor, 0);
  const total = somar(devido);
  const totalPago = somar(pago);
  const fiado = Number(
    (await db.selectFrom('conta_receber').select((eb) => eb.fn.sum<number>('valor_centavos').as('v')).where(filtro, '=', ref.id).executeTakeFirst())?.v ?? 0,
  );
  // C-Q14: o consumo do funcionário quita a conta, como débito dele.
  const consumo = ref.tipo === 'pedido' ? Number((await db.selectFrom('adiantamento').select('valor_centavos').where('pedido_id', '=', ref.id).executeTakeFirst())?.valor_centavos ?? 0) : 0;
  const liquido = totalPago - devolvido + fiado + consumo - total;

  return {
    ref,
    titulo: h.titulo,
    canal: h.canal,
    mesa: h.mesa,
    pedidos: pedidos.map((p) => ({ id: p.id, numero: p.numero, etapa: p.etapa, total: p.total })),
    itens: vivos.flatMap((p) =>
      p.itens.filter((i) => i.quantidade > i.quantidadeCancelada).map((i) => ({ pedido: p.numero, descricao: i.descricao, quantidade: i.quantidade - i.quantidadeCancelada, total: i.total, observacao: i.observacao })),
    ),
    entregador: pedidos[0]?.canal === 'delivery' ? pedidos[0].entregador : null,
    servico: { centesimos: h.linha.servico_centesimos, removido },
    desconto,
    produtosBrutos,
    devido,
    pago,
    ajusteServico,
    saldo,
    total,
    totalPago,
    devolvido,
    fiado,
    falta: Math.max(0, -liquido),
    aDevolver: Math.max(0, liquido - pendentes),
    pagamentos,
    devolucoes,
    fechadaEm: h.fechadaEm,
  };
}

/** A conta de um pedido pelo número: a comanda, se for de mesa; o próprio pedido, se não. */
export async function contaDoPedido(db: Kysely<Database>, numero: number): Promise<Conta> {
  const p = await db.selectFrom('pedido').select(['id', 'comanda_id']).where('numero', '=', numero).executeTakeFirst();
  if (!p) throw naoEncontrado('Pedido');
  return buscarConta(db, p.comanda_id ? { tipo: 'comanda', id: p.comanda_id } : { tipo: 'pedido', id: p.id });
}

/** Trava a linha da conta: pagamentos simultâneos na mesma conta entram um de cada vez. */
async function travarConta(trx: Kysely<Database>, ref: RefConta) {
  if (ref.tipo === 'comanda') {
    const c = await trx.selectFrom('comanda').select(['id', 'fechada_em']).where('id', '=', ref.id).forUpdate().executeTakeFirst();
    if (!c) throw naoEncontrado('Comanda');
    return { fechada: !!c.fechada_em, encerrado: false };
  }
  const p = await trx.selectFrom('pedido').select(['id', 'etapa', 'comanda_id']).where('id', '=', ref.id).forUpdate().executeTakeFirst();
  if (!p) throw naoEncontrado('Pedido');
  if (p.comanda_id) throw new ErroDeRegra('use_a_comanda', 'Pedido de mesa é pago na conta da comanda');
  return { fechada: false, encerrado: p.etapa === 'recusado' || p.etapa === 'cancelado' };
}

async function turnoAberto(trx: Kysely<Database>) {
  return trx.selectFrom('turno_caixa').select(['id', 'aberto_em']).where('fechado_em', 'is', null).forUpdate().executeTakeFirst();
}

/** FIN-067: horário real entre a abertura do turno aberto (se houver) e agora. */
function conferirHorario(ocorridoEm: Date | null | undefined, turno: { aberto_em: Date } | undefined, instante: Date): Date {
  if (!ocorridoEm) return instante;
  if (ocorridoEm > instante || (turno && ocorridoEm < turno.aberto_em)) {
    throw new ErroDeRegra('horario_invalido', 'O horário real precisa estar entre a abertura do turno e agora (FIN-067)');
  }
  return ocorridoEm;
}

const colunaDa = (ref: RefConta) => (ref.tipo === 'comanda' ? { comanda_id: ref.id } : { pedido_id: ref.id });

// ── Receber ────────────────────────────────────────────────────────────────

const centavos = z.number().int().min(0);

export const pagamentoSchema = z
  .object({
    vendaRapida: z.boolean().optional(),
    /** FIN-051: gerada no aparelho, uma por tentativa de pagamento. */
    chave: z.string().trim().min(8).max(100),
    meio: z.enum(MEIOS),
    destino: z.enum(['caixa', 'conta', 'maquininha', 'entregador']).nullish(),
    /** Valor para a conta, sem a gorjeta. */
    valor: centavos,
    gorjeta: centavos.default(0),
    /** FIN-064: distribuição editada pelo operador; sem ela, proporcional ao saldo. */
    componentes: z.object({ produtos: centavos, entrega: centavos, servico: centavos }).nullish(),
    /** Dinheiro: quanto o cliente entregou, para o troco. */
    recebido: centavos.nullish(),
    ocorridoEm: z.coerce.date().nullish(),
    /** FIN-051: a pessoa confirmou que é outro pagamento, igual a um recente. */
    confirmarSemelhante: z.boolean().default(false),
    /** C-Q02: bandeira do vale (Alelo, Pluxee…), quando há bandeiras cadastradas. */
    bandeira: z.string().trim().min(1).max(40).nullish(),
  })
  .refine((p) => p.valor + p.gorjeta > 0, { message: 'Informe o valor', path: ['valor'] });
export type NovoPagamento = z.input<typeof pagamentoSchema>;

/**
 * Registra um pagamento confirmado (FIN-061). Idempotente pela chave (FIN-051). Dinheiro no
 * caixa entra no turno aberto; Pix, cartão e vale não passam pela gaveta (seção 5.2).
 */
/**
 * C-Q02 (PAG-002): com bandeiras cadastradas, o vale diz qual é e ela tem de estar na lista. No caixa
 * e no salão é obrigatória; o entregador, que recebe na porta, pode deixar sem (vale a taxa geral do
 * vale, FIN-066). Sem lista, o vale fica sem bandeira.
 */
async function bandeiraValida(db: Kysely<Database>, bandeira: string | null | undefined, obrigatoria: boolean): Promise<string | null> {
  const aceitas = await parametro<string[]>(db, 'vale_bandeiras', []);
  if (!bandeira) {
    if (obrigatoria && aceitas.length) throw new ErroDeRegra('bandeira_obrigatoria', 'Escolha a bandeira do vale');
    return null;
  }
  const achada = aceitas.find((b) => b.toLowerCase() === bandeira.toLowerCase());
  if (!achada) throw new ErroDeRegra('bandeira_invalida', `A bandeira ${bandeira} não está entre as aceitas (Configurações)`);
  return achada;
}

export async function receberPagamento(db: Db, ator: Ator, ref: RefConta, entrada: NovoPagamento, instante = new Date()): Promise<Conta> {
  await db.transaction().execute(trx => receberPagamentoEm(trx, ator, ref, entrada, instante));
  avisarPedidos();
  return buscarConta(db, ref);
}

export async function receberPagamentoEm(trx: Kysely<Database>, ator: Ator, ref: RefConta, entrada: NovoPagamento, instante: Date) {
  const d = pagamentoSchema.parse(entrada);
  const destino: DestinoPagamento = d.destino ?? existe(DESTINOS[d.meio][0], 'Destino do pagamento');
  if (d.meio === 'pix' && destino === 'entregador' && !pode(ator, 'cx_proprio')) {
    throw semPermissao('Só o caixa pode registrar Pix na conta do entregador');
  }
  if (!DESTINOS[d.meio].includes(destino)) throw new ErroDeRegra('destino_invalido', 'Este meio de pagamento não vai para esse destino');
  const bandeira = d.meio === 'vale' ? await bandeiraValida(trx, d.bandeira, podeReceber(ator)) : null;
  if (!podeReceber(ator)) {
    // FIN-048: o entregador registra o que recebeu na própria entrega, com ele ou na maquininha que levou.
    const p = ref.tipo === 'pedido' ? await trx.selectFrom('pedido').select(['entregador_id', 'etapa']).where('id', '=', ref.id).executeTakeFirst() : null;
    const daEntrega = p?.entregador_id === ator.id && p.etapa === 'entrega' && (destino === 'entregador' || destino === 'maquininha');
    if (!daEntrega) throw semPermissao('Você não tem permissão para receber pagamentos');
  }

  const estado = await travarConta(trx, ref);
  const existente = await trx.selectFrom('pagamento').select(['comanda_id', 'pedido_id']).where('chave', '=', d.chave).executeTakeFirst();
  if (existente) {
    // Reenvio do mesmo pagamento: nada novo (FIN-051).
    if ((existente.comanda_id ?? existente.pedido_id) !== ref.id) throw new ErroDeRegra('chave_repetida', 'Esta chave já foi usada em outra conta', 409);
    return;
  }
  if (estado.fechada) throw new ErroDeRegra('conta_fechada', 'Esta conta já foi fechada', 409);
  if (estado.encerrado) throw new ErroDeRegra('conta_fechada', 'Pedido recusado ou cancelado não recebe pagamento', 409);

  const conta = await buscarConta(trx, ref);
  if (d.valor > conta.falta) throw new ErroDeRegra('maior_que_falta', `Falta receber ${(conta.falta / 100).toFixed(2).replace('.', ',')}`);

  let partes: Record<ComponenteComSaldo, number>;
  if (d.componentes) {
    partes = d.componentes;
    if (somar(partes) !== d.valor) throw new ErroDeRegra('distribuicao_invalida', 'A distribuição precisa somar o valor pago');
    for (const k of COM_SALDO) {
      if (partes[k] > Math.max(0, conta.saldo[k])) throw new ErroDeRegra('distribuicao_invalida', 'A distribuição passa do saldo de um componente (FIN-061)');
    }
  } else {
    partes = alocarProporcional(d.valor, conta.saldo);
    // Saldos já reduzidos por devolução podem somar menos que o que falta: o resto fica nos produtos.
    partes.produtos += d.valor - somar(partes);
  }
  const valor = d.valor + d.gorjeta;

  if (!d.confirmarSemelhante) {
    const recente = conta.pagamentos.find(
      (p) => !p.reverteId && !p.revertido && p.meio === d.meio && p.valor === valor && instante.getTime() - p.ocorridoEm.getTime() < JANELA_SEMELHANTE_MS,
    );
    if (recente) throw new ErroDeRegra('pagamento_semelhante', 'Já há um pagamento igual nesta conta há pouco. É outro pagamento?', 409);
  }

  let recebido: number | null = null;
  let troco = 0;
  if (d.meio === 'dinheiro' && d.recebido != null) {
    if (d.recebido < valor) throw new ErroDeRegra('recebido_insuficiente', 'O valor entregue é menor que o valor pago em dinheiro');
    recebido = d.recebido;
    troco = d.recebido - valor;
  }

  const turno = await turnoAberto(trx);
  const ocorrido = conferirHorario(d.ocorridoEm, turno, instante);
  let turnoId: string | null = null;
  let movimentoId: string | null = null;
  if (destino === 'caixa') {
    if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para receber em dinheiro', 409);
    turnoId = turno.id;
    movimentoId = (
      await trx
        .insertInto('movimento_caixa')
        .values({
          turno_id: turno.id,
          tipo: 'venda',
          valor_centavos: valor,
          descricao: `${conta.titulo}: dinheiro`,
          autor_id: ator.id,
          ocorrido_em: ocorrido,
          lancado_depois: !!d.ocorridoEm,
        })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
  }
  let entregadorId: string | null = null;
  if (destino === 'entregador') {
    if (!conta.entregador) throw new ErroDeRegra('sem_entregador', 'Este pedido não saiu com entregador');
    entregadorId = conta.entregador.id;
  }

  const { id } = await trx
    .insertInto('pagamento')
    .values({
      chave: d.chave,
      ...colunaDa(ref),
      meio: d.meio,
      bandeira,
      destino,
      entregador_id: entregadorId,
      valor_centavos: valor,
      produtos_centavos: partes.produtos,
      entrega_centavos: partes.entrega,
      servico_centavos: partes.servico,
      gorjeta_centavos: d.gorjeta,
      recebido_centavos: recebido,
      troco_centavos: troco,
      turno_id: turnoId,
      movimento_caixa_id: movimentoId,
      autor_id: ator.id,
      ocorrido_em: ocorrido,
      lancado_depois: !!d.ocorridoEm,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  await registrarAuditoria(trx, {
    autor_id: ator.id,
    acao: 'pagamento.receber',
    entidade: 'pagamento',
    entidade_id: id,
    depois: { conta: ref, meio: d.meio, destino, valor, componentes: { ...partes, gorjeta: d.gorjeta }, troco, ocorridoEm: ocorrido, lancadoDepois: !!d.ocorridoEm },
  });
  // Sob a trava da conta, o último pagamento e a retirada são confirmados juntos.
  if (d.vendaRapida && ref.tipo === 'pedido' && conta.canal === 'balcao' && conta.pedidos[0]?.etapa === 'pronto'
    && d.valor === conta.falta && conta.aDevolver === 0 && pode(ator, 'ped_criar') && await balcaoSemPreparo(trx, ref.id)) {
    await mudarEtapaEm(trx, ator, ref.id, 'concluido', {}, instante);
  }
}

/**
 * Corrigir um pagamento é lançar a reversão vinculada (FIN-050, FIN-051): nada é apagado. Quem
 * lançou desfaz o próprio pagamento com a conta aberta; os outros casos pedem `ped_cancel`.
 */
export async function reverterPagamento(db: Db, ator: Ator, pagamentoId: string, motivo: string, instante = new Date()): Promise<Conta> {
  const m = texto.parse(motivo);
  const ref = await db.transaction().execute(async (trx) => {
    const p = await trx.selectFrom('pagamento').selectAll().where('id', '=', pagamentoId).executeTakeFirst();
    if (!p) throw naoEncontrado('Pagamento');
    const ref: RefConta = p.comanda_id ? { tipo: 'comanda', id: p.comanda_id } : { tipo: 'pedido', id: existe(p.pedido_id, 'Conta do pagamento') };
    const estado = await travarConta(trx, ref);
    if (estado.fechada) throw new ErroDeRegra('conta_fechada', 'Esta conta já foi fechada: use a devolução', 409);
    if (!(pode(ator, 'ped_cancel') || (p.autor_id === ator.id && podeReceber(ator)))) throw semPermissao('Você não tem permissão para desfazer este pagamento');
    if (p.reverte_id) throw new ErroDeRegra('nao_reversivel', 'Uma reversão não é desfeita', 409);
    if (await trx.selectFrom('conciliacao_item').select('conciliacao_id').where('pagamento_id', '=', p.id).executeTakeFirst()) {
      throw new ErroDeRegra('nao_reversivel', 'Este pagamento já foi conciliado com o repasse da maquininha: corrija pela devolução', 409);
    }
    if (await trx.selectFrom('repasse_item').select('repasse_id').where('pagamento_id', '=', p.id).executeTakeFirst()) {
      throw new ErroDeRegra('nao_reversivel', 'O entregador já repassou parte deste pagamento: corrija pelo acerto', 409);
    }
    if (await trx.selectFrom('pagamento').select('id').where('reverte_id', '=', p.id).executeTakeFirst()) {
      throw new ErroDeRegra('ja_revertido', 'Este pagamento já foi desfeito', 409);
    }
    const titulo = (await cabecalho(trx, ref)).titulo;
    let turnoId: string | null = null;
    let movimentoId: string | null = null;
    if (p.destino === 'caixa') {
      const turno = await turnoAberto(trx);
      if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para desfazer um pagamento em dinheiro', 409);
      turnoId = turno.id;
      movimentoId = (
        await trx
          .insertInto('movimento_caixa')
          .values({
            turno_id: turno.id,
            tipo: 'reversao',
            valor_centavos: -p.valor_centavos,
            descricao: `Desfeito: ${titulo}, dinheiro (${m})`,
            autor_id: ator.id,
            ocorrido_em: instante,
            reverte_id: p.movimento_caixa_id,
          })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    }
    const { id } = await trx
      .insertInto('pagamento')
      .values({
        chave: `reversao:${p.id}`,
        ...colunaDa(ref),
        meio: p.meio,
        destino: p.destino,
        entregador_id: p.entregador_id,
        valor_centavos: -p.valor_centavos,
        produtos_centavos: -p.produtos_centavos,
        entrega_centavos: -p.entrega_centavos,
        servico_centavos: -p.servico_centavos,
        gorjeta_centavos: -p.gorjeta_centavos,
        turno_id: turnoId,
        movimento_caixa_id: movimentoId,
        autor_id: ator.id,
        ocorrido_em: instante,
        reverte_id: p.id,
        motivo: m,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'pagamento.reverter', entidade: 'pagamento', entidade_id: id, motivo: m, antes: p });
    return ref;
  });
  avisarPedidos();
  return buscarConta(db, ref);
}

// ── Taxa de serviço e fechamento ───────────────────────────────────────────

/**
 * FIN-003 e FIN-063: o cliente pediu para tirar a taxa de serviço. Vale mesmo com pagamentos
 * feitos; o que foi pago a mais aparece como valor a devolver.
 */
export async function removerServico(db: Db, ator: Ator, ref: RefConta, motivo: string, instante = new Date()): Promise<Conta> {
  if (!podeReceber(ator)) throw semPermissao();
  const m = texto.parse(motivo);
  await db.transaction().execute(async (trx) => {
    const estado = await travarConta(trx, ref);
    if (estado.fechada) throw new ErroDeRegra('conta_fechada', 'Esta conta já foi fechada', 409);
    const conta = await buscarConta(trx, ref);
    if (conta.servico.removido) throw new ErroDeRegra('ja_removido', 'A taxa de serviço já foi removida', 409);
    if (conta.servico.centesimos === 0) throw new ErroDeRegra('sem_servico', 'Esta conta não tem taxa de serviço');
    const valores = { servico_removido_em: instante, servico_removido_por: ator.id, servico_removido_motivo: m };
    if (ref.tipo === 'comanda') await trx.updateTable('comanda').set(valores).where('id', '=', ref.id).execute();
    else await trx.updateTable('pedido').set(valores).where('id', '=', ref.id).execute();
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'conta.remover_servico',
      entidade: ref.tipo,
      entidade_id: ref.id,
      motivo: m,
      antes: { servico: conta.devido.servico, servicoPago: conta.pago.servico },
    });
  });
  avisarPedidos();
  return buscarConta(db, ref);
}

export const descontoDaContaSchema = z.object({
  tipo: z.enum(['valor', 'percentual']),
  /** Centavos, ou centésimos de ponto no percentual (1000 = 10%). */
  valor: z.number().int().min(1),
  motivo: texto,
});

/**
 * PRC-005: desconto na conta toda (mesa ou pedido avulso), em R$ ou %, sobre os produtos, com
 * motivo. Vale com a conta aberta, mesmo com pagamentos feitos: o pago acima do novo total fica a
 * devolver. Dar de novo troca o anterior; tudo fica na auditoria.
 */
export async function darDesconto(db: Db, ator: Ator, ref: RefConta, entrada: z.input<typeof descontoDaContaSchema>, instante = new Date()): Promise<Conta> {
  if (!pode(ator, 'ped_desc')) throw semPermissao('Você não tem permissão para dar desconto');
  const d = descontoDaContaSchema.parse(entrada);
  if (d.tipo === 'percentual' && d.valor > 10_000) throw new ErroDeRegra('desconto_invalido', 'O desconto vai até 100%');
  await db.transaction().execute(async (trx) => {
    const estado = await travarConta(trx, ref);
    if (estado.fechada) throw new ErroDeRegra('conta_fechada', 'Esta conta já foi fechada', 409);
    if (estado.encerrado) throw new ErroDeRegra('etapa_invalida', 'Este pedido foi cancelado ou recusado', 409);
    const conta = await buscarConta(trx, ref);
    if (conta.produtosBrutos <= 0) throw new ErroDeRegra('sem_produtos', 'A conta não tem produtos para dar desconto');
    if (d.tipo === 'valor' && d.valor > conta.produtosBrutos) throw new ErroDeRegra('desconto_invalido', `O desconto passa dos produtos (${(conta.produtosBrutos / 100).toFixed(2).replace('.', ',')})`);
    const valores = { desconto_tipo: d.tipo, desconto_valor: d.valor, desconto_motivo: d.motivo, desconto_por: ator.id, desconto_em: instante };
    if (ref.tipo === 'comanda') await trx.updateTable('comanda').set(valores).where('id', '=', ref.id).execute();
    else {
      await trx.updateTable('pedido').set(valores).where('id', '=', ref.id).execute();
      const texto_ = d.tipo === 'valor' ? `R$ ${(d.valor / 100).toFixed(2).replace('.', ',')}` : `${String(d.valor / 100).replace('.', ',')}%`;
      await trx.insertInto('pedido_evento').values({ pedido_id: ref.id, autor_id: ator.id, evento: `Desconto na conta: ${texto_} (${d.motivo})` }).execute();
    }
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'conta.desconto',
      entidade: ref.tipo,
      entidade_id: ref.id,
      motivo: d.motivo,
      antes: conta.desconto ? { tipo: conta.desconto.tipo, valor: conta.desconto.valor, centavos: conta.desconto.centavos } : null,
      depois: { tipo: d.tipo, valor: d.valor },
    });
  });
  avisarPedidos();
  return buscarConta(db, ref);
}

/** PRC-005 (c): tirar o desconto da conta, enquanto ela está aberta. */
export async function tirarDesconto(db: Db, ator: Ator, ref: RefConta): Promise<Conta> {
  if (!pode(ator, 'ped_desc')) throw semPermissao('Você não tem permissão para mudar o desconto');
  await db.transaction().execute(async (trx) => {
    const estado = await travarConta(trx, ref);
    if (estado.fechada) throw new ErroDeRegra('conta_fechada', 'Esta conta já foi fechada', 409);
    const conta = await buscarConta(trx, ref);
    if (!conta.desconto) throw new ErroDeRegra('sem_desconto', 'Esta conta não tem desconto', 409);
    const valores = { desconto_tipo: null, desconto_valor: null, desconto_motivo: null, desconto_por: null, desconto_em: null };
    if (ref.tipo === 'comanda') await trx.updateTable('comanda').set(valores).where('id', '=', ref.id).execute();
    else {
      await trx.updateTable('pedido').set(valores).where('id', '=', ref.id).execute();
      await trx.insertInto('pedido_evento').values({ pedido_id: ref.id, autor_id: ator.id, evento: 'Desconto na conta tirado' }).execute();
    }
    await registrarAuditoria(trx, {
      autor_id: ator.id,
      acao: 'conta.tirar_desconto',
      entidade: ref.tipo,
      entidade_id: ref.id,
      antes: { tipo: conta.desconto.tipo, valor: conta.desconto.valor, centavos: conta.desconto.centavos, motivo: conta.desconto.motivo },
    });
  });
  avisarPedidos();
  return buscarConta(db, ref);
}

/**
 * Fechar a conta da mesa (FIN-002): só quitada e sem valor a devolver em aberto. Pedido ainda
 * na cozinha impede; pedido pronto é dado como entregue. A mesa fica livre.
 */
export async function fecharComanda(db: Db, ator: Ator, comandaId: string, instante = new Date()): Promise<Conta> {
  if (!podeReceber(ator)) throw semPermissao();
  const ref: RefConta = { tipo: 'comanda', id: comandaId };
  await db.transaction().execute(async (trx) => {
    const estado = await travarConta(trx, ref);
    if (estado.fechada) throw new ErroDeRegra('conta_fechada', 'Esta conta já foi fechada', 409);
    const conta = await buscarConta(trx, ref);
    if (conta.falta > 0) throw new ErroDeRegra('conta_em_aberto', `Falta receber ${(conta.falta / 100).toFixed(2).replace('.', ',')}`, 409);
    if (conta.aDevolver > 0) throw new ErroDeRegra('devolucao_pendente', 'Há valor pago a mais: registre a devolução antes de fechar', 409);
    const naCozinha = conta.pedidos.filter((p) => p.etapa === 'aguardando' || p.etapa === 'preparo');
    const naCozinhaAinda = naCozinha[0];
    if (naCozinhaAinda) throw new ErroDeRegra('pedido_na_cozinha', `O pedido #${naCozinhaAinda.numero} ainda está na cozinha`, 409);
    for (const p of conta.pedidos.filter((x) => x.etapa === 'pronto')) {
      await trx.updateTable('pedido').set({ etapa: 'concluido', encerrado_em: instante }).where('id', '=', p.id).execute();
      await trx.insertInto('pedido_evento').values({ pedido_id: p.id, autor_id: ator.id, evento: 'Entregue ao fechar a conta' }).execute();
    }
    await trx.updateTable('comanda').set({ fechada_em: instante }).where('id', '=', comandaId).execute();
    for (const p of conta.pedidos) {
      await trx.insertInto('pedido_evento').values({ pedido_id: p.id, autor_id: ator.id, evento: `Conta da ${conta.titulo.toLowerCase()} fechada` }).execute();
    }
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'comanda.fechar', entidade: 'comanda', entidade_id: comandaId, depois: { total: conta.total, pago: conta.totalPago } });
  });
  avisarPedidos();
  return buscarConta(db, ref);
}

// ── Devolução ao cliente ───────────────────────────────────────────────────

export const devolucaoSchema = z.object({ valor: z.number().int().positive(), meio: z.enum(MEIOS), motivo: texto });

/** FIN-016: pedir a devolução do que foi pago a mais. Fica pendente até a saída real. */
export async function pedirDevolucao(db: Db, ator: Ator, ref: RefConta, entrada: z.input<typeof devolucaoSchema>): Promise<Conta> {
  if (!pode(ator, 'ped_cancel')) throw semPermissao('Você não tem permissão para devolver dinheiro');
  const d = devolucaoSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    await travarConta(trx, ref);
    const conta = await buscarConta(trx, ref);
    if (d.valor > conta.aDevolver) {
      throw new ErroDeRegra('devolucao_maior', conta.aDevolver ? `Só há ${(conta.aDevolver / 100).toFixed(2).replace('.', ',')} a devolver` : 'Não há valor a devolver nesta conta', 409);
    }
    const { id } = await trx
      .insertInto('devolucao')
      .values({ ...colunaDa(ref), valor_centavos: d.valor, meio: d.meio, motivo: d.motivo, pedido_por: ator.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'devolucao.pedir', entidade: 'devolucao', entidade_id: id, motivo: d.motivo, depois: { conta: ref, ...d } });
  });
  return buscarConta(db, ref);
}

/** FIN-016: a devolução saiu de verdade. Em dinheiro, sai da gaveta do turno aberto. */
export async function confirmarDevolucao(db: Db, ator: Ator, devolucaoId: string, instante = new Date()): Promise<Conta> {
  const ref = await db.transaction().execute(async (trx) => {
    const d = await trx.selectFrom('devolucao').selectAll().where('id', '=', devolucaoId).forUpdate().executeTakeFirst();
    if (!d) throw naoEncontrado('Devolução');
    if (d.confirmado_em) throw new ErroDeRegra('ja_confirmada', 'Esta devolução já foi confirmada', 409);
    const ref: RefConta = d.comanda_id ? { tipo: 'comanda', id: d.comanda_id } : { tipo: 'pedido', id: existe(d.pedido_id, 'Conta da devolução') };
    let movimentoId: string | null = null;
    if (d.meio === 'dinheiro') {
      if (!pode(ator, 'cx_proprio')) throw semPermissao('Dinheiro devolvido sai do caixa: peça a quem opera o caixa');
      const turno = await turnoAberto(trx);
      if (!turno) throw new ErroDeRegra('caixa_fechado', 'Abra o caixa para devolver em dinheiro', 409);
      movimentoId = (
        await trx
          .insertInto('movimento_caixa')
          .values({
            turno_id: turno.id,
            tipo: 'devolucao_cliente',
            valor_centavos: -d.valor_centavos,
            descricao: `Devolução ao cliente, ${(await cabecalho(trx, ref)).titulo}: ${d.motivo}`,
            autor_id: ator.id,
            ocorrido_em: instante,
          })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    } else if (!pode(ator, 'ped_cancel')) {
      throw semPermissao('Você não tem permissão para devolver dinheiro');
    }
    await trx.updateTable('devolucao').set({ confirmado_por: ator.id, confirmado_em: instante, movimento_caixa_id: movimentoId }).where('id', '=', d.id).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'devolucao.confirmar', entidade: 'devolucao', entidade_id: d.id, antes: { confirmado: false }, depois: { confirmado: true } });
    return ref;
  });
  return buscarConta(db, ref);
}

// ── Fiado ──────────────────────────────────────────────────────────────────

export const fiadoSchema = z.object({
  /** FIN-004, CLI-002: só cliente cadastrado; confere o limite e a restrição de crédito (C-Q06, C-Q15). */
  clienteId: z.uuid(),
  /** Exceção autorizada ao limite ou à restrição, com o motivo; o cadastro não muda. */
  excecao: z.string().trim().nullish().transform((v) => v || null),
  vencimento: z.iso.date().nullish(),
  motivo: z.string().trim().nullish().transform((v) => v || null),
});

/**
 * FIN-004, FIN-005: o que falta na conta vira conta a receber do cliente cadastrado, sem pagamento
 * fictício; a mesa fecha. CLI-002: proprietários e quem vê as restrições completas.
 */
export async function converterEmFiado(db: Db, ator: Ator, ref: RefConta, entrada: z.input<typeof fiadoSchema>, instante = new Date()): Promise<Conta> {
  if (!temAcessoTotal(ator.perfil) && !pode(ator, 'cl_restr')) throw semPermissao('Você não tem permissão para deixar conta no fiado');
  const d = fiadoSchema.parse(entrada);
  await db.transaction().execute(async (trx) => {
    const estado = await travarConta(trx, ref);
    if (estado.fechada) throw new ErroDeRegra('conta_fechada', 'Esta conta já foi fechada', 409);
    if (estado.encerrado) throw new ErroDeRegra('conta_fechada', 'Pedido recusado ou cancelado não vai para o fiado', 409);
    const conta = await buscarConta(trx, ref);
    if (conta.falta <= 0) throw new ErroDeRegra('sem_saldo', 'Não falta nada nesta conta');
    const c = await trx.selectFrom('cliente').select(['nome', 'telefone', 'limite_credito_centavos', 'restricao_credito', 'ativo', 'bloqueado_em']).where('id', '=', d.clienteId).forUpdate().executeTakeFirst();
    if (!c || !c.ativo) throw naoEncontrado('Cliente');
    // CLI-003: cliente bloqueado não ganha fiado novo, nem com exceção.
    if (c.bloqueado_em) throw new ErroDeRegra('cliente_bloqueado', `${c.nome} está bloqueado e não recebe fiado novo`, 409);
    {
      const aberto = (await saldoDeFiado(trx, [d.clienteId])).get(d.clienteId) ?? 0;
      const passa = c.limite_credito_centavos !== null && aberto + conta.falta > c.limite_credito_centavos;
      // C-Q15: com as duas condições, a exceção precisa citar as duas.
      if ((passa || c.restricao_credito) && !d.excecao) {
        const motivos = [c.restricao_credito && 'tem restrição de crédito', passa && `passaria do limite de ${((c.limite_credito_centavos ?? 0) / 100).toFixed(2).replace('.', ',')} (já deve ${(aberto / 100).toFixed(2).replace('.', ',')})`].filter(Boolean);
        throw new ErroDeRegra('credito_bloqueado', `${c.nome} ${motivos.join(' e ')}. Para seguir, registre a exceção com o motivo.`, 409);
      }
    }
    const { id } = await trx
      .insertInto('conta_receber')
      .values({
        cliente_nome: c.nome,
        cliente_telefone: c.telefone,
        descricao: `Fiado, ${conta.titulo} (${conta.pedidos.map((p) => `#${p.numero}`).join(', ')})`,
        valor_centavos: conta.falta,
        vencimento: d.vencimento ?? null,
        ...colunaDa(ref),
        autorizado_por: ator.id,
        motivo: d.motivo,
        cliente_id: d.clienteId,
        excecao: d.excecao,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    for (const p of conta.pedidos) {
      await trx.insertInto('pedido_evento').values({ pedido_id: p.id, autor_id: ator.id, evento: `Fiado para ${c.nome}: ${(conta.falta / 100).toFixed(2).replace('.', ',')}` }).execute();
    }
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'conta.fiado', entidade: 'conta_receber', entidade_id: id, motivo: d.motivo, depois: { conta: ref, valor: conta.falta, cliente: c.nome, clienteId: d.clienteId } });
  });
  avisarPedidos();
  return ref.tipo === 'comanda' && (await buscarConta(db, ref)).pedidos.every((p) => p.etapa !== 'aguardando' && p.etapa !== 'preparo')
    ? fecharComanda(db, ator, ref.id, instante)
    : buscarConta(db, ref);
}
