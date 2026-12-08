import { randomBytes } from 'node:crypto';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { acompanhar, cardapioPublico, horarios, turnoDeVenda } from '../cardapio/cardapio.ts';
import { situacaoDoHorario } from '../cardapio/horarios.ts';
import type { Db } from '../db/index.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';
import { conferirSaldoDoCardapio } from '../estoque/vendas.ts';
import { buscarConta } from '../pagamentos/pagamentos.ts';
import { avisarPedidos } from '../pedidos/avisos.ts';
import { avisarEquipe } from '../integracoes/push.ts';
import { buscarPedido, calcularLinhas, comandaAberta, parametro } from '../pedidos/pedidos.ts';

/**
 * MES-001: QR Code na mesa. Cada mesa tem um código secreto fixo; com ele, o cliente vê o cardápio
 * da mesa, faz pedidos (que esperam a equipe confirmar), chama o garçom, pede a conta e vê a conta.
 * Os avisos chegam à equipe pelo mesmo fluxo ao vivo dos pedidos (D-08).
 */

/** Pedidos do QR esperando confirmação numa mesa: acima disso, o cliente espera o garçom. */
const MAX_AGUARDANDO = 5;

const novoCodigo = () => randomBytes(9).toString('base64url');

/** Garante um código para cada mesa do salão (as mesas novas ganham o seu na primeira leitura). */
async function garantirCodigos(db: Kysely<Database>): Promise<number> {
  const quantidade = await parametro(db, 'mesas_quantidade', 12);
  const existentes = new Set((await db.selectFrom('mesa_qr').select('mesa').execute()).map((m) => m.mesa));
  const faltam = Array.from({ length: quantidade }, (_, i) => i + 1).filter((n) => !existentes.has(n));
  if (faltam.length) {
    await db
      .insertInto('mesa_qr')
      .values(faltam.map((mesa) => ({ mesa, codigo: novoCodigo() })))
      .onConflict((oc) => oc.column('mesa').doNothing())
      .execute();
  }
  return quantidade;
}

/** Configurações → Mesas: os códigos para imprimir. Quem muda o dia a dia (CFG-001). */
export async function codigosDasMesas(db: Db, ator: Ator) {
  if (!pode(ator, 'cfg_dia_a_dia')) throw semPermissao('Você não tem permissão para imprimir os QR das mesas');
  const quantidade = await garantirCodigos(db);
  return db.selectFrom('mesa_qr').select(['mesa', 'codigo', 'criado_em as criadoEm']).where('mesa', '<=', quantidade).orderBy('mesa').execute();
}

/** Troca o código de uma mesa (foto do QR vazou): o QR antigo para de funcionar. Só os proprietários. */
export async function trocarCodigo(db: Db, ator: Ator, mesa: number) {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários trocam o QR de uma mesa');
  const quantidade = await garantirCodigos(db);
  if (mesa < 1 || mesa > quantidade) throw new ErroDeRegra('mesa_invalida', `O salão tem ${quantidade} mesas`);
  const codigo = novoCodigo();
  await db.transaction().execute(async (trx) => {
    await trx.updateTable('mesa_qr').set({ codigo, criado_em: new Date() }).where('mesa', '=', mesa).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'mesa.trocar_qr', entidade: 'mesa', entidade_id: String(mesa) });
  });
  return { mesa, codigo };
}

/** A mesa do código; código trocado, ou de mesa que saiu do salão, não abre nada. */
async function mesaDoCodigo(db: Kysely<Database>, codigo: string): Promise<number> {
  const c = z.string().trim().min(8).max(40).safeParse(codigo);
  const m = c.success ? await db.selectFrom('mesa_qr').select('mesa').where('codigo', '=', c.data).executeTakeFirst() : undefined;
  const quantidade = await parametro(db, 'mesas_quantidade', 12);
  if (!m || m.mesa > quantidade) throw new ErroDeRegra('mesa_nao_encontrada', 'Mesa não encontrada. Escaneie de novo o QR que está na mesa.', 404);
  return m.mesa;
}

/** A conta da mesa como o cliente vê: itens, serviço, o que foi pago e o que falta. Sem nomes da equipe. */
async function contaParaOCliente(db: Kysely<Database>, mesa: number) {
  const c = await db.selectFrom('comanda').select('id').where('mesa', '=', mesa).where('fechada_em', 'is', null).executeTakeFirst();
  if (!c) return null;
  const conta = await buscarConta(db, { tipo: 'comanda', id: c.id });
  const aguardando = await Promise.all(conta.pedidos.filter((p) => p.etapa === 'aguardando').map((p) => buscarPedido(db, p.id)));
  return {
    itens: conta.itens.map((i) => ({ descricao: i.descricao, quantidade: i.quantidade, total: i.total })),
    /** Pedidos do QR que a equipe ainda não confirmou: não entram no total. */
    aguardando: aguardando.flatMap((p) => p.itens.filter((i) => i.quantidade > i.quantidadeCancelada).map((i) => ({ descricao: i.descricao, quantidade: i.quantidade - i.quantidadeCancelada, total: i.total }))),
    produtos: conta.devido.produtos,
    servico: conta.devido.servico,
    servicoCentesimos: conta.servico.removido ? 0 : conta.servico.centesimos,
    total: conta.total,
    pago: conta.totalPago - conta.devolvido,
    falta: conta.falta,
  };
}

async function chamadosAbertos(db: Kysely<Database>, mesa: number) {
  const abertos = await db.selectFrom('mesa_chamado').select('tipo').where('mesa', '=', mesa).where('atendido_em', 'is', null).execute();
  return { garcom: abertos.some((c) => c.tipo === 'garcom'), conta: abertos.some((c) => c.tipo === 'conta') };
}

/** O que o celular do cliente mostra ao abrir o QR: o cardápio do salão, a conta e os chamados. */
export async function mesaPublica(db: Kysely<Database>, codigo: string, instante = new Date()) {
  const mesa = await mesaDoCodigo(db, codigo);
  const cardapio = await cardapioPublico(db, 'salao', instante);
  return {
    mesa,
    catalogo: cardapio.catalogo,
    horario: cardapio.horario,
    proximasDatas: cardapio.proximasDatas,
    telefone: cardapio.telefone,
    conta: await contaParaOCliente(db, mesa),
    chamados: await chamadosAbertos(db, mesa),
  };
}

export const pedidoDaMesaSchema = z.object({
  /** Gerada no aparelho: reenviar não repete o pedido e serve para acompanhar. */
  chave: z.string().trim().min(16).max(100),
  observacao: z.string().trim().max(300).nullish(),
  itens: z
    .array(z.object({ quantidade: z.number().int().min(1).max(20), sabores: z.array(z.uuid()).min(1).max(2), tamanhoId: z.uuid().nullish(), complementos: z.array(z.uuid()).max(10).default([]), observacao: z.string().trim().max(200).nullish() }))
    .min(1)
    .max(30),
});

/**
 * Pedido feito pelo QR (MES-001 a): vai para a comanda da mesa (abre a comanda se a mesa está
 * livre) e espera a equipe confirmar; só então sai a comanda na Celark e vai para preparo.
 * Valem os horários, a disponibilidade e a proteção do estoque do cardápio digital.
 */
export async function pedirPelaMesa(db: Db, codigo: string, entrada: z.input<typeof pedidoDaMesaSchema>, instante = new Date()) {
  const mesa = await mesaDoCodigo(db, codigo);
  const d = pedidoDaMesaSchema.parse(entrada);
  const existente = await db.selectFrom('pedido').select('id').where('chave_publica', '=', d.chave).executeTakeFirst();
  if (existente) return acompanhar(db, d.chave);
  const agora = situacaoDoHorario(await horarios(db), instante);
  if (!agora.aberto) throw new ErroDeRegra('fechado', 'O restaurante está fechado agora. Chame o garçom.', 409);
  const sabores = [...new Set(d.itens.flatMap((i) => i.sabores))];
  const turnoAgora = turnoDeVenda(agora.turno?.id);
  const foraDoTurno = turnoAgora ? await db.selectFrom('produto').select('nome').where('id', 'in', sabores).where(sql<boolean>`not (${turnoAgora} = any(turnos))`).execute() : [];
  if (foraDoTurno.length) throw new ErroDeRegra('fora_do_turno', `${foraDoTurno.map((p) => p.nome).join(', ')}: só no outro horário. Tire do pedido para continuar.`, 409);
  const linhas = (await calcularLinhas(db, null, 'salao', d.itens.map((i) => ({ ...i, observacao: i.observacao ?? null, desconto: null })), instante)).map((l, ordem) => ({ ...l, ordem }));
  if (linhas.some((l) => l.peso_gramas)) throw new ErroDeRegra('item_invalido', 'Comida por peso é pesada no balcão');

  let numeroCriado = 0;
  await db.transaction().execute(async (trx) => {
    const comandaId = await comandaAberta(trx, mesa, null);
    // Trava a comanda: dois celulares da mesma mesa não passam juntos do limite.
    await trx.selectFrom('comanda').select('id').where('id', '=', comandaId).forUpdate().execute();
    const esperando = await trx.selectFrom('pedido').select('id').where('comanda_id', '=', comandaId).where('etapa', '=', 'aguardando').execute();
    if (esperando.length >= MAX_AGUARDANDO) throw new ErroDeRegra('muitos_pedidos', 'Já há pedidos desta mesa esperando o garçom. Aguarde ele confirmar.', 409);
    await conferirSaldoDoCardapio(trx, linhas.map((l) => ({ produtoId: l.produto_id ?? null, quantidade: l.quantidade })));
    const { valor: numero } = await trx.updateTable('contador').set((eb) => ({ valor: eb('valor', '+', 1) })).where('nome', '=', 'pedido').returning('valor').executeTakeFirstOrThrow();
    numeroCriado = numero;
    const { id } = await trx
      .insertInto('pedido')
      .values({
        numero,
        canal: 'salao',
        origem: 'mesa',
        comanda_id: comandaId,
        mesa,
        observacao: d.observacao ?? null,
        etapa: 'aguardando',
        criado_em: instante,
        // Na mesa, a taxa de serviço é da comanda.
        servico_centesimos: 0,
        chave_publica: d.chave,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx.insertInto('pedido_item').values(linhas.map((l) => ({ ...l, pedido_id: id }))).execute();
    await trx.insertInto('pedido_evento').values({ pedido_id: id, autor_id: null, evento: 'Pedido pelo QR da mesa: esperando a equipe confirmar' }).execute();
    await registrarAuditoria(trx, { autor_id: null, acao: 'pedido.mesa_qr', entidade: 'pedido', entidade_id: id, depois: { numero, mesa, ...d } });
  });
  avisarPedidos();
  avisarEquipe(db, { tipo: 'pedido_qr', mesa, numero: numeroCriado });
  return acompanhar(db, d.chave);
}

/** "Chamar o garçom" ou "Pedir a conta" (MES-001 b, c). Tocar de novo com o chamado aberto não repete o aviso. */
export async function chamarNaMesa(db: Db, codigo: string, tipo: 'garcom' | 'conta') {
  const mesa = await mesaDoCodigo(db, codigo);
  const t = z.enum(['garcom', 'conta']).parse(tipo);
  const novo = await db.insertInto('mesa_chamado').values({ mesa, tipo: t }).onConflict((oc) => oc.columns(['mesa', 'tipo']).where('atendido_em', 'is', null).doNothing()).returning('id').executeTakeFirst();
  avisarPedidos();
  // AVI-001 (g): só o primeiro toque avisa no celular (tocar de novo não repete).
  if (novo) avisarEquipe(db, { tipo: 'chamado', mesa, chamado: t });
  return chamadosAbertos(db, mesa);
}

const podeAtender = (ator: Ator) => pode(ator, 'ped_criar') || pode(ator, 'cx_proprio');

/** Para a equipe: chamados em aberto e pedidos do QR esperando confirmação, do mais antigo ao mais novo. */
export async function avisosDasMesas(db: Kysely<Database>, ator: Ator) {
  if (!podeAtender(ator)) return { chamados: [], pedidos: [] };
  const chamados = await db.selectFrom('mesa_chamado').select(['id', 'mesa', 'tipo', 'criado_em as criadoEm']).where('atendido_em', 'is', null).orderBy('criado_em').execute();
  const ids = await db.selectFrom('pedido').select('id').where('origem', '=', 'mesa').where('etapa', '=', 'aguardando').orderBy('criado_em').execute();
  const pedidos = await Promise.all(ids.map((p) => buscarPedido(db, p.id)));
  return {
    chamados,
    pedidos: pedidos.map((p) => ({
      id: p.id,
      numero: p.numero,
      mesa: p.mesa,
      criadoEm: p.criadoEm,
      total: p.subtotal,
      observacao: p.observacao,
      itens: p.itens.map((i) => ({ quantidade: i.quantidade - i.quantidadeCancelada, descricao: i.descricao, observacao: i.observacao })),
    })),
  };
}

/** "Vou lá": quem toca primeiro assume; o aviso some para os outros. */
export async function atenderChamado(db: Db, ator: Ator, chamadoId: string) {
  if (!podeAtender(ator)) throw semPermissao();
  const id = z.uuid().parse(chamadoId);
  await db.transaction().execute(async (trx) => {
    const c = await trx.selectFrom('mesa_chamado').select(['mesa', 'tipo', 'atendido_em', 'atendido_por']).where('id', '=', id).forUpdate().executeTakeFirst();
    if (!c) throw naoEncontrado('Chamado');
    if (c.atendido_em) {
      const quem = c.atendido_por ? await trx.selectFrom('pessoa').select(['nome', 'apelido']).where('id', '=', c.atendido_por).executeTakeFirst() : undefined;
      throw new ErroDeRegra('ja_atendido', `${quem ? (quem.apelido ?? quem.nome) : 'Alguém'} já está indo à mesa ${c.mesa}`, 409);
    }
    await trx.updateTable('mesa_chamado').set({ atendido_por: ator.id, atendido_em: new Date() }).where('id', '=', id).execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'mesa.atender', entidade: 'mesa', entidade_id: String(c.mesa), depois: { tipo: c.tipo } });
  });
  avisarPedidos();
}
