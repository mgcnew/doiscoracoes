import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import { urlDaFoto } from '../arquivos/fotos.ts';
import { conquistasDoPedido } from '../fidelidade/fidelidade.ts';
import { pode, type Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import { carregarPromocoes, montarCatalogo } from '../catalogo/catalogo.ts';
import { promocaoValeAgora } from '../catalogo/preco.ts';
import type { Db } from '../db/index.ts';
import type { Database, EtapaPedido } from '../db/schema.ts';
import { ErroDeRegra, naoEncontrado, semPermissao } from '../erros.ts';
import { avisarPedidos } from '../pedidos/avisos.ts';
import { bloqueioDoTelefone, calcularLinhas, clientePeloTelefone, normalizarTelefone, parametro, servicoDoCanal, soDigitos } from '../pedidos/pedidos.ts';
import { registrarAviso, registrarComanda } from '../integracoes/eventos.ts';
import { avisarEquipe } from '../integracoes/push.ts';
import { calcularTaxaEntrega, regraDeEntrega, rotaDoAmbiente, type CalculaRota } from '../integracoes/rota.ts';
import { conferirSaldoDoCardapio, produtosSemSaldo, sincronizarPedido } from '../estoque/vendas.ts';
import { horariosSchema, proximasDatas, proximoTurno, situacaoDoHorario, type Horarios } from './horarios.ts';

const HORARIOS_PADRAO: Horarios = { turnos: [{ id: 'noite', nome: 'Noite', inicio: '18:00', fim: '23:30' }], dias: {}, especiais: [] };

export async function horarios(db: Kysely<Database>): Promise<Horarios> {
  return horariosSchema.parse(await parametro(db, 'horarios', HORARIOS_PADRAO));
}

/** C-Q16.1, D-06, CFG-001: horários são do dia a dia (proprietários e quem tem a permissão). */
export async function definirHorarios(db: Db, ator: Ator, entrada: unknown): Promise<Horarios> {
  if (!pode(ator, 'cfg_dia_a_dia')) throw semPermissao('Você não tem permissão para mudar os horários');
  const h = horariosSchema.parse(entrada);
  const ids = new Set(h.turnos.map((t) => t.id));
  if ([...Object.values(h.dias).flat(), ...h.especiais.flatMap((e) => e.turnos)].some((t) => !ids.has(t))) {
    throw new ErroDeRegra('turno_invalido', 'Há dia com um turno que não existe');
  }
  await db.transaction().execute(async (trx) => {
    const antes = await parametro(trx, 'horarios', null);
    await trx
      .insertInto('parametro')
      .values({ chave: 'horarios', valor: JSON.stringify(h) })
      .onConflict((oc) => oc.column('chave').doUpdateSet({ valor: JSON.stringify(h), atualizado_em: new Date() }))
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'parametro.horarios', entidade: 'parametro', entidade_id: 'horarios', antes, depois: h });
  });
  return h;
}

/** C-05: confirmação automática dos pedidos do cardápio, desligada por padrão; do dia a dia (CFG-001). */
export async function definirConfirmacaoAutomatica(db: Db, ator: Ator, ligada: boolean): Promise<void> {
  if (!pode(ator, 'cfg_dia_a_dia')) throw semPermissao('Você não tem permissão para mudar esta configuração');
  const v = z.boolean().parse(ligada);
  await db.transaction().execute(async (trx) => {
    const antes = await parametro(trx, 'cardapio_confirmacao_automatica', false);
    await trx
      .insertInto('parametro')
      .values({ chave: 'cardapio_confirmacao_automatica', valor: JSON.stringify(v) })
      .onConflict((oc) => oc.column('chave').doUpdateSet({ valor: JSON.stringify(v), atualizado_em: new Date() }))
      .execute();
    await registrarAuditoria(trx, { autor_id: ator.id, acao: 'parametro.cardapio_confirmacao_automatica', entidade: 'parametro', entidade_id: 'cardapio_confirmacao_automatica', antes, depois: v });
  });
}

/**
 * CAR-004: os mais pedidos dos últimos 30 dias, em todos os canais (decisão de 09/12/2026).
 * Conta a quantidade vendida menos a cancelada; no meio a meio, cada sabor conta metade.
 * Pedidos recusados, cancelados ou ainda esperando confirmação não entram.
 */
export async function maisPedidos(db: Kysely<Database>, instante = new Date(), dias = 30): Promise<string[]> {
  const desde = new Date(instante.getTime() - dias * 24 * 60 * 60 * 1000);
  const r = await sql<{ produto_id: string }>`
    select v.produto_id
      from pedido_item i
      join pedido p on p.id = i.pedido_id
      cross join lateral unnest(i.variacoes) as s(variacao_id)
      join variacao v on v.id = s.variacao_id::uuid
     where p.criado_em >= ${desde} and p.criado_em <= ${instante}
       and p.etapa not in ('recusado', 'cancelado', 'aguardando')
       and i.quantidade > i.quantidade_cancelada
     group by v.produto_id
     order by sum((i.quantidade - i.quantidade_cancelada)::numeric / greatest(cardinality(i.variacoes), 1)) desc, v.produto_id
     limit 20`.execute(db);
  return r.rows.map((x) => x.produto_id);
}

/** Cardápio público (sem login, FIN-034): o catálogo do canal, se está aberto e o que o cliente precisa saber. */
export async function cardapioPublico(db: Kysely<Database>, canal: 'retirada' | 'delivery' | 'salao', instante = new Date()) {
  const [base, semSaldo, h, vendidos] = await Promise.all([montarCatalogo(db, { canal, instante }), produtosSemSaldo(db), horarios(db), maisPedidos(db, instante)]);
  const horario = situacaoDoHorario(h, instante);
  // Horário por produto (decisão de 03/12/2026): aberto, o produto de outro turno some do cardápio.
  // Comida por peso só é vendida no salão e no balcão, depois de pesada: não aparece para o cliente.
  // CAR-005 (decisão de 09/12/2026): o turno de agora (ou o próximo, fechado) vem primeiro: no
  // almoço as refeições, à noite as pizzas. Produto do outro turno aparece no fim da categoria,
  // marcado e sem pedir ("Só à noite, a partir das 18h"); o pedido continua recusado (C-05).
  const turno = turnoDeVenda(horario.turno?.id) ?? turnoDeVenda(proximoTurno(h, instante));
  const inicioDo = (id: string) => h.turnos.find((t) => t.id === id)?.inicio.slice(0, 5).replace(':00', 'h').replace(':', 'h') ?? '';
  const quando = (id: string) => `${id === 'noite' ? 'Só à noite' : 'Só no almoço'}, a partir das ${inicioDo(id)}`;
  const foraDoTurno = (turnos: string[]) => !!turno && !turnos.includes(turno);
  // C-Q11: produto controlado sem saldo aparece como indisponível para o cliente.
  const categorias = base.categorias
    .map((c) => ({
      ...c,
      produtos: c.produtos
        .filter((p) => p.tipo !== 'peso' && !p.foraDoDia)
        .map(p => ({ ...p, variacoes: p.variacoes.filter(v => v.canaisVenda.includes(canal === 'salao' ? 'salao' : 'cardapio')) }))
        .filter(p => p.variacoes.length > 0)
        .map((p) => ({
          ...(semSaldo.has(p.id) ? { ...p, disponivel: false } : p),
          ...(foraDoTurno(p.turnos) && { foraDoTurno: quando(p.turnos[0] ?? '') }),
        }))
        .sort((a, b) => Number(foraDoTurno(a.turnos)) - Number(foraDoTurno(b.turnos))),
    }))
    .filter((c) => c.produtos.length > 0);
  // Categoria com algo para pedir agora vem antes; a ordem cadastrada vale dentro de cada grupo.
  const temAgora = (c: (typeof categorias)[number]) => c.produtos.some((p) => !foraDoTurno(p.turnos));
  const catalogo = { ...base, categorias: [...categorias.filter(temAgora), ...categorias.filter((c) => !temAgora(c))] };
  // PRM-001: promoções que valem agora no canal, para o carrossel (com ou sem desconto).
  const visiveis = new Map(categorias.flatMap(c => c.produtos.map(p => [p.id, p.variacoes] as const)));
  const promocoes = (await carregarPromocoes(db))
    .filter((p) => promocaoValeAgora(p, { canal, instante }))
    .map(p => ({ ...p, semAlvos: !p.alvos.length, alvos: p.alvos.filter(a =>
      visiveis.get(a.produtoId)?.some(v => !a.variacaoId || v.id === a.variacaoId)) }))
    .filter(p => (p.semAlvos || p.alvos.length > 0)
      && (p.link?.tipo !== 'produto' || visiveis.has(p.link.id ?? '')))
    .map((p) => ({
      id: p.id,
      nome: p.nome,
      descricao: p.descricao ?? null,
      tipo: p.tipo,
      imagem: p.imagem ?? null,
      link: p.link ?? (p.alvos[0] ? { tipo: 'produto' as const, id: p.alvos[0].produtoId } : { tipo: 'nenhum' as const, id: null }),
    }));
  const vendaveis = new Set(catalogo.categorias.flatMap((c) => c.produtos.filter((p) => p.disponivel).map((p) => p.id)));
  return {
    catalogo,
    promocoes,
    /** CAR-004: até 5 produtos, os mais vendidos que o cliente pode pedir agora. */
    maisPedidos: vendidos.filter((id) => vendaveis.has(id)).slice(0, 5),
    horario,
    /** C-Q16.1: datas especiais dos próximos 7 dias, para o aviso no topo do cardápio. */
    proximasDatas: proximasDatas(h, instante),
    taxaEntrega: await parametro(db, 'taxa_entrega_cardapio_centavos', 0),
    /** Com o cálculo pela rota ligado, a taxa aparece depois do endereço. */
    taxaPelaRota: !!rotaDoAmbiente() && !!(await regraDeEntrega(db)).origem,
    telefone: await parametro(db, 'telefone_restaurante', ''),
  };
}

/** Os produtos marcam almoço e noite; um turno com outro nome não esconde nada. */
export const turnoDeVenda = (id: string | undefined) => (id === 'almoco' || id === 'noite' ? id : null);

const texto = z.string().trim().min(1).max(200);

export const pedidoPublicoSchema = z
  .object({
    /** Gerada no aparelho do cliente: reenviar não cria outro pedido e serve para acompanhar. */
    chave: z.string().trim().min(16).max(100),
    modo: z.enum(['retirada', 'delivery']),
    nome: texto,
    telefone: z.string().refine((t) => (soDigitos(t) ?? '').length >= 10, 'Informe o telefone com DDD'),
    endereco: z.string().trim().max(300).nullish(),
    /** CLI-004: cidade do endereço em campos; outra cidade não é aceita. */
    cidade: z.string().trim().max(80).nullish(),
    /** CLI-005: nome que a pessoa deu ao endereço (Casa, Trabalho...). */
    enderecoRotulo: z.string().trim().min(1).max(40).nullish(),
    observacao: z.string().trim().max(300).nullish(),
    /** FIN-035: intenção, não pagamento. */
    pagamento: z.enum(['pix', 'dinheiro', 'cartao']),
    trocoPara: z.number().int().positive().nullish(),
    /** D-13: o cliente aceitou receber avisos deste pedido pelo WhatsApp. */
    whatsapp: z.boolean().default(false),
    itens: z
      .array(z.object({ quantidade: z.number().int().min(1).max(20), sabores: z.array(z.uuid()).min(1).max(2), variacaoId: z.uuid().optional(), tamanhoId: z.uuid().nullish(), complementos: z.array(z.uuid()).max(10).default([]), observacao: z.string().trim().max(200).nullish() }))
      .min(1)
      .max(30),
  })
  .refine((p) => p.modo === 'retirada' || p.endereco, { message: 'Informe o endereço de entrega', path: ['endereco'] });

const PAGAMENTO = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão' } as const;

/**
 * Pedido do cardápio do cliente (C-05, C-Q10): fora do horário, com item indisponível ou dados
 * inválidos, é recusado **antes** de tirar o número. Entra aguardando confirmação da equipe, ou
 * direto em preparo com a confirmação automática ligada. A taxa de entrega é a de exemplo até o
 * cálculo pela rota (etapa 11b), marcada para a equipe conferir.
 */
export async function criarPedidoDoCardapio(db: Db, entrada: z.input<typeof pedidoPublicoSchema>, instante = new Date(), rota: CalculaRota | null = rotaDoAmbiente()) {
  const d = pedidoPublicoSchema.parse(entrada);
  const existente = await db.selectFrom('pedido').select(['id', 'numero']).where('chave_publica', '=', d.chave).executeTakeFirst();
  if (existente) return acompanhar(db, d.chave);
  // CLI-003: telefone bloqueado não pede pelo cardápio; a mensagem não diz que é bloqueio.
  if (await bloqueioDoTelefone(db, d.telefone)) throw new ErroDeRegra('pedido_nao_recebido', 'Não conseguimos receber seu pedido pelo cardápio. Ligue para o restaurante.', 422);
  const agora = situacaoDoHorario(await horarios(db), instante);
  if (!agora.aberto) throw new ErroDeRegra('fechado', 'O restaurante está fechado agora. Dá para ver o cardápio, mas não fazer pedido.', 409);
  // Horário por produto: o cardápio não mostra, e o backend recusa, o que é de outro turno.
  const sabores = [...new Set(d.itens.flatMap((i) => i.sabores))];
  const turnoAgora = turnoDeVenda(agora.turno?.id);
  const foraDoTurno = turnoAgora ? await db.selectFrom('produto').select('nome').where('id', 'in', sabores).where(sql<boolean>`not (${turnoAgora} = any(turnos))`).execute() : [];
  if (foraDoTurno.length) throw new ErroDeRegra('fora_do_turno', `${foraDoTurno.map((p) => p.nome).join(', ')}: só no outro horário. Tire do pedido para continuar.`, 409);
  const linhas = (await calcularLinhas(db, null, d.modo, d.itens.map((i) => ({ ...i, observacao: i.observacao ?? null, desconto: null })), instante)).map((l, ordem) => ({ ...l, ordem }));
  const automatica = await parametro(db, 'cardapio_confirmacao_automatica', false);
  // EST-02: pela rota quando o cálculo está ligado; senão, a taxa fixa do cardápio, para a equipe conferir.
  let taxa = 0;
  let distancia: number | null = null;
  let taxaMotivo: string | null = null;
  if (d.modo === 'delivery') {
    const r = await calcularTaxaEntrega(db, d.endereco ?? '', rota, d.cidade);
    if (r.tipo === 'fora_da_cidade') throw new ErroDeRegra('fora_da_cidade', `Não entregamos em ${r.cidade}. Dá para retirar no balcão.`);
    if (r.tipo === 'fora_da_area') throw new ErroDeRegra('fora_da_area', 'Este endereço fica fora da nossa área de entrega. Dá para retirar no balcão.');
    if (r.tipo === 'rota') {
      taxa = r.taxa;
      distancia = r.metros;
    } else {
      taxa = await parametro(db, 'taxa_entrega_cardapio_centavos', 0);
      taxaMotivo = `Taxa fixa do cardápio (${r.motivo})`;
    }
  }
  const telefone = normalizarTelefone(d.telefone);
  const intencao = `${PAGAMENTO[d.pagamento]} na ${d.modo === 'delivery' ? 'entrega' : 'retirada'}${d.pagamento === 'dinheiro' && d.trocoPara ? `, troco para ${(d.trocoPara / 100).toFixed(2).replace('.', ',')}` : ''}`;
  const etapa: EtapaPedido = automatica ? 'preparo' : 'aguardando';
  let numeroCriado = 0;
  await db.transaction().execute(async (trx) => {
    await conferirSaldoDoCardapio(trx, linhas.map((l) => ({ produtoId: l.produto_id ?? null, quantidade: l.quantidade })));
    const { valor: numero } = await trx.updateTable('contador').set((eb) => ({ valor: eb('valor', '+', 1) })).where('nome', '=', 'pedido').returning('valor').executeTakeFirstOrThrow();
    numeroCriado = numero;
    // FIN-032, FIN-034: o pedido entra no histórico do cliente pelo telefone; nada do cadastro é mostrado a quem pede.
    let clienteId = await clientePeloTelefone(trx, telefone);
    if (!clienteId) {
      clienteId = (await trx.insertInto('cliente').values({ nome: d.nome, telefone }).returning('id').executeTakeFirstOrThrow()).id;
      if (d.modo === 'delivery' && d.endereco) {
        await trx.insertInto('cliente_endereco').values({ cliente_id: clienteId, rotulo: d.enderecoRotulo ?? 'Do cardápio', endereco: d.endereco, preferido: true }).execute();
      }
    }
    const { id } = await trx
      .insertInto('pedido')
      .values({
        numero,
        canal: d.modo,
        origem: 'cardapio',
        cliente_nome: d.nome,
        cliente_telefone: telefone,
        endereco: d.modo === 'delivery' ? (d.endereco ?? null) : null,
        taxa_entrega_centavos: taxa,
        taxa_calculada_centavos: taxa,
        taxa_entrega_manual: d.modo === 'delivery' && distancia === null,
        taxa_entrega_motivo: taxaMotivo,
        distancia_metros: distancia,
        whatsapp_consentimento: d.whatsapp,
        observacao: d.observacao ?? null,
        etapa,
        criado_em: instante,
        preparo_em: automatica ? instante : null,
        servico_centesimos: await servicoDoCanal(trx, d.modo),
        cliente_id: clienteId,
        pagamento_intencao: intencao,
        chave_publica: d.chave,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx.insertInto('pedido_item').values(linhas.map((l) => ({ ...l, pedido_id: id }))).execute();
    await trx
      .insertInto('pedido_evento')
      .values([
        { pedido_id: id, autor_id: null, evento: automatica ? 'Recebido pelo cardápio digital e enviado para preparo' : 'Recebido pelo cardápio digital' },
        { pedido_id: id, autor_id: null, evento: `Pagamento escolhido: ${intencao} (não confirmado)` },
        ...(d.modo === 'delivery'
          ? [{ pedido_id: id, autor_id: null, evento: distancia === null ? 'Taxa de entrega fixa do cardápio: conferir o endereço' : `Taxa pela rota: ${(distancia / 1000).toFixed(1).replace('.', ',')} km` }]
          : []),
      ])
      .execute();
    if (automatica) {
      await sincronizarPedido(trx, id, null);
      await registrarComanda(trx, id, 'novo', {}, instante);
      await registrarAviso(trx, id, 'confirmado');
    }
    await registrarAuditoria(trx, { autor_id: null, acao: 'pedido.cardapio', entidade: 'pedido', entidade_id: id, depois: { numero, ...d, telefone } });
  });
  avisarPedidos();
  // AVI-001 (g): esperando a equipe confirmar, avisa no celular de quem confirma pedidos.
  if (etapa === 'aguardando') avisarEquipe(db, { tipo: 'pedido_novo', numero: numeroCriado, onde: d.modo === 'delivery' ? 'Delivery' : 'Retirada', cliente: d.nome ?? null });
  return acompanhar(db, d.chave);
}

const ETAPA_CLIENTE: Record<EtapaPedido, string> = {
  aguardando: 'Esperando o restaurante confirmar',
  preparo: 'Em preparo',
  pronto: 'Pronto',
  entrega: 'Saiu para entrega',
  concluido: 'Entregue',
  recusado: 'Não foi aceito pelo restaurante',
  cancelado: 'Cancelado',
};

/** Acompanhamento pelo cliente: só número, etapa e total, pela chave que só o aparelho dele tem. */
async function entregadorParaOCliente(db: Kysely<Database>, id: string) {
  const e = await db.selectFrom('pessoa').select(['nome', 'apelido', 'foto']).where('id', '=', id).executeTakeFirst();
  return e ? { nome: e.apelido ?? e.nome, foto: urlDaFoto(e.foto) } : null;
}

export async function acompanhar(db: Kysely<Database>, chave: string) {
  const p = await db.selectFrom('pedido').select(['id', 'numero', 'etapa', 'canal', 'taxa_entrega_centavos', 'taxa_nova_tentativa_centavos', 'motivo_recusa', 'entregador_id', 'cliente_id', 'criado_em']).where('chave_publica', '=', chave).executeTakeFirst();
  if (!p) throw naoEncontrado('Pedido');
  const itens = await db.selectFrom('pedido_item').select(['quantidade', 'quantidade_cancelada', 'unitario_centavos', 'desconto_centavos']).where('pedido_id', '=', p.id).execute();
  const produtos = itens.reduce((t, i) => t + (i.quantidade - i.quantidade_cancelada) * (i.unitario_centavos - i.desconto_centavos), 0);
  return {
    numero: p.numero,
    etapa: p.etapa,
    situacao: ETAPA_CLIENTE[p.etapa],
    modo: p.canal === 'delivery' ? 'delivery' : 'retirada',
    total: produtos + p.taxa_entrega_centavos + p.taxa_nova_tentativa_centavos,
    motivoRecusa: p.motivo_recusa,
    // FOT-001: com o pedido na rua, o cliente vê quem vai chegar.
    entregador: p.etapa === 'entrega' && p.entregador_id ? await entregadorParaOCliente(db, p.entregador_id) : null,
    // FID-004: o adesivo e os troféus que este pedido rendeu (ou perdeu).
    conquistas: await conquistasDoPedido(db, p),
  };
}
