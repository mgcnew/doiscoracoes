import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import { pode, temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import { horarios } from '../cardapio/cardapio.ts';
import { situacaoDoHorario } from '../cardapio/horarios.ts';
import { horaLocal } from '../catalogo/preco.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra, semPermissao } from '../erros.ts';
import { despesasEntre, listarContasFinanceiras, listarContasPagar } from '../financeiro/financeiro.ts';
import { recebiveis } from '../financeiro/maquininha.ts';
import { disponivelParaRepasse } from '../financeiro/repasses.ts';
import { situacaoDaValidade } from '../compras/compras.ts';
import { parametro, pedidosEmAndamento } from '../pedidos/pedidos.ts';
import { quedaAvisada } from '../integracoes/whatsappSaude.ts';
import { avisosOcultos } from './avisosOcultos.ts';
import { inicioDoDia, maisVendidos, recebimentosEntre, resumir, somarDias, vendasEntre, type Venda } from './vendas.ts';

const veFinanceiro = (ator: Ator) => pode(ator, 'fin_ver');
const exigirFinanceiro = (ator: Ator) => {
  if (!veFinanceiro(ator)) throw semPermissao('Você não tem acesso a financeiro e relatórios');
};

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const ddmm = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
const diaSemana = (data: string) => new Date(`${data}T12:00:00Z`).getUTCDay();

export type ChavePeriodo = 'hoje' | 'ontem' | 'semana' | 'mes' | 'outro';

/** "Outras datas" no Início: no máximo um ano, sem passar de hoje. */
export const MAX_DIAS_LIVRE = 366;

interface Janela {
  inicio: Date;
  fim: Date;
  /** Datas locais AAAA-MM-DD, fim exclusivo. */
  de: string;
  ate: string;
  anterior: { inicio: Date; fim: Date; rotulo: string };
}

/** Período do painel e o período anterior equivalente, até o mesmo ponto (comparação justa). */
export function janela(chave: ChavePeriodo, instante: Date, livre?: { de: string; ate: string }): Janela {
  const hoje = horaLocal(instante).data;
  if (chave === 'outro') {
    if (!livre) throw new ErroDeRegra('dados_invalidos', 'Escolha as datas do período');
    const { de, ate } = periodoSchema.parse(livre);
    if (ate > hoje) throw new ErroDeRegra('dados_invalidos', 'A data final não pode passar de hoje');
    const dias = Math.round((Date.parse(somarDias(ate, 1)) - Date.parse(de)) / 86_400_000);
    if (dias > MAX_DIAS_LIVRE) throw new ErroDeRegra('dados_invalidos', 'Escolha um período de até um ano');
    // Terminando hoje, vale até agora; o período anterior tem o mesmo tamanho, logo antes.
    const fimDia = inicioDoDia(somarDias(ate, 1));
    const fim = ate === hoje ? instante : fimDia;
    const antes = somarDias(de, -dias);
    return {
      inicio: inicioDoDia(de),
      fim,
      de,
      ate: somarDias(ate, 1),
      anterior: { inicio: inicioDoDia(antes), fim: new Date(inicioDoDia(antes).getTime() + (fim.getTime() - inicioDoDia(de).getTime())), rotulo: 'período anterior' },
    };
  }
  const decorrido = instante.getTime() - inicioDoDia(hoje).getTime();
  if (chave === 'hoje' || chave === 'ontem') {
    const dia = chave === 'hoje' ? hoje : somarDias(hoje, -1);
    const antes = somarDias(dia, -7);
    const fim = chave === 'hoje' ? instante : inicioDoDia(somarDias(dia, 1));
    return {
      inicio: inicioDoDia(dia),
      fim,
      de: dia,
      ate: somarDias(dia, 1),
      anterior: { inicio: inicioDoDia(antes), fim: new Date(inicioDoDia(antes).getTime() + (fim.getTime() - inicioDoDia(dia).getTime())), rotulo: `${DIAS_LONGOS[diaSemana(antes)] ?? ''} ${diaSemana(antes) % 6 === 0 ? 'passado' : 'passada'}` },
    };
  }
  if (chave === 'semana') {
    const seg = somarDias(hoje, -((diaSemana(hoje) + 6) % 7));
    const antes = somarDias(seg, -7);
    const dur = inicioDoDia(hoje).getTime() - inicioDoDia(seg).getTime() + decorrido;
    return { inicio: inicioDoDia(seg), fim: instante, de: seg, ate: somarDias(seg, 7), anterior: { inicio: inicioDoDia(antes), fim: new Date(inicioDoDia(antes).getTime() + dur), rotulo: 'semana passada' } };
  }
  const primeiro = `${hoje.slice(0, 7)}-01`;
  const [a, m] = hoje.split('-').map(Number) as [number, number];
  const antesPrimeiro = `${m === 1 ? a - 1 : a}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}-01`;
  const dur = inicioDoDia(hoje).getTime() - inicioDoDia(primeiro).getTime() + decorrido;
  const proximo = `${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`;
  return { inicio: inicioDoDia(primeiro), fim: instante, de: primeiro, ate: proximo, anterior: { inicio: inicioDoDia(antesPrimeiro), fim: new Date(inicioDoDia(antesPrimeiro).getTime() + dur), rotulo: 'mês passado' } };
}

/** Barras do gráfico: por hora (dia), por dia (semana) ou por semana do mês. */
function barras(chave: ChavePeriodo, j: Janela, vendas: Venda[], instante: Date) {
  const agora = horaLocal(instante);
  const dias = Math.round((Date.parse(j.ate) - Date.parse(j.de)) / 86_400_000);
  // Outras datas: um dia por hora, até duas semanas por dia (mais que isso não cabe), depois por semana.
  const porHora = chave === 'hoje' || chave === 'ontem' || (chave === 'outro' && dias === 1);
  const porDia = chave === 'semana' || (chave === 'outro' && dias > 1 && dias <= 14);
  if (porHora) {
    const ehHoje = j.de === agora.data;
    return Array.from({ length: 14 }, (_, k) => {
      const h = 10 + k;
      const valor = vendas.filter((v) => Number(horaLocal(v.concluidaEm).hora.slice(0, 2)) === h).reduce((t, v) => t + v.valor, 0);
      const tipo = ehHoje && h > Number(agora.hora.slice(0, 2)) ? 'futuro' : ehHoje && h === Number(agora.hora.slice(0, 2)) ? 'agora' : 'valor';
      return { rotulo: `${h}h`, valor: tipo === 'futuro' ? null : valor, tipo };
    });
  }
  if (porDia) {
    return Array.from({ length: dias }, (_, k) => {
      const dia = somarDias(j.de, k);
      const tipo = dia > agora.data ? 'futuro' : dia === agora.data ? 'agora' : 'valor';
      const valor = vendas.filter((v) => horaLocal(v.concluidaEm).data === dia).reduce((t, v) => t + v.valor, 0);
      return { rotulo: `${DIAS[diaSemana(dia)]} ${dia.slice(8, 10)}`, valor: tipo === 'futuro' ? null : valor, tipo };
    });
  }
  const semanas = [];
  for (let de = j.de; de < j.ate; de = somarDias(de, 7)) {
    const ate = somarDias(de, 7) < j.ate ? somarDias(de, 7) : j.ate;
    const tipo = de > agora.data ? 'futuro' : ate > agora.data ? 'agora' : 'valor';
    const valor = vendas
      .filter((v) => {
        const d = horaLocal(v.concluidaEm).data;
        return d >= de && d < ate;
      })
      .reduce((t, v) => t + v.valor, 0);
    semanas.push({ rotulo: `${ddmm(de)} a ${ddmm(somarDias(ate, -1))}`, valor: tipo === 'futuro' ? null : valor, tipo });
  }
  return semanas;
}

/**
 * Início (painel). REL-004: o operacional vai para todos que veem o Início; vendas, despesas,
 * contas e saldos só com "Ver financeiro e relatórios" (e a API não manda sem a permissão).
 */
export async function painel(db: Kysely<Database>, ator: Ator, chave: ChavePeriodo, instante = new Date(), livre?: { de: string; ate: string }) {
  const [h, emAndamento, caixa, naRua, baixoEstoque, avisoDias] = await Promise.all([
    horarios(db),
    pedidosEmAndamento(db),
    db.selectFrom('turno_caixa as t').innerJoin('pessoa', 'pessoa.id', 't.aberto_por').select(['t.aberto_em', 't.periodo', 'pessoa.nome']).where('t.fechado_em', 'is', null).executeTakeFirst(),
    db.selectFrom('pedido').select(['entregador_id']).where('etapa', '=', 'entrega').execute(),
    db
      .selectFrom('item_estoque as i')
      .leftJoin('movimento_estoque as m', 'm.item_id', 'i.id')
      .select(['i.id', 'i.nome', 'i.minimo_mil', 'i.validade', sql<number>`coalesce(sum(m.quantidade_mil), 0)::int`.as('saldo')])
      .where('i.ativo', '=', true)
      .groupBy('i.id')
      .execute(),
    parametro(db, 'validade_aviso_dias', 3),
  ]);
  const ativos = emAndamento.filter((p) => ['aguardando', 'preparo', 'pronto', 'entrega'].includes(p.etapa));
  const abaixo = baixoEstoque.filter((i) => i.minimo_mil > 0 && i.saldo < i.minimo_mil);
  /** AVI-002: `itens` diz o que há no aviso; limpo, ele só volta quando entrar um item novo. */
  const alertas: Array<{ tipo: string; titulo: string; texto: string; para: string; itens: string[] }> = [];
  const aguardando = ativos.filter((p) => p.etapa === 'aguardando');
  if (aguardando.length) alertas.push({ tipo: 'pedidos', titulo: `${aguardando.length} ${aguardando.length === 1 ? 'pedido espera' : 'pedidos esperam'} confirmação`, texto: 'Do cardápio digital.', para: '/pedidos', itens: aguardando.map((p) => String(p.numero)) });
  // FIN-024: aviso de validade, sem bloquear a venda (decisão de 03/12/2026).
  const validade = baixoEstoque.map((i) => ({ ...i, situacao: situacaoDaValidade(i.validade, horaLocal(instante).data, avisoDias) })).filter((i) => i.situacao === 'perto' || i.situacao === 'vencida');
  if (validade.length) {
    const vencidos = validade.filter((i) => i.situacao === 'vencida').length;
    alertas.push({
      tipo: 'validade',
      titulo: vencidos ? `${vencidos} ${vencidos === 1 ? 'item vencido' : 'itens vencidos'} no estoque` : `${validade.length} ${validade.length === 1 ? 'item vence' : 'itens vencem'} em breve`,
      texto: validade.slice(0, 3).map((i) => i.nome).join(', '),
      para: '/estoque',
      itens: validade.map((i) => `${i.id}:${i.situacao}`),
    });
  }
  // INT-002: o WhatsApp do restaurante caiu; só os proprietários conectam de novo.
  const queda = temAcessoTotal(ator.perfil) ? await quedaAvisada(db) : null;
  if (queda) alertas.push({ tipo: 'whatsapp', titulo: 'WhatsApp do restaurante desconectado', texto: 'Os clientes não estão recebendo os avisos dos pedidos.', para: '/configuracoes?secao=whatsapp', itens: [queda.desde] });
  if (abaixo.length) alertas.push({ tipo: 'estoque', titulo: `${abaixo.length} ${abaixo.length === 1 ? 'item abaixo' : 'itens abaixo'} do mínimo`, texto: abaixo.slice(0, 3).map((i) => i.nome).join(', '), para: '/estoque', itens: abaixo.map((i) => i.id) });

  const operacional = {
    agora: {
      horario: situacaoDoHorario(h, instante),
      caixa: caixa ? { aberto: true, por: caixa.nome, desde: caixa.aberto_em, periodo: caixa.periodo } : { aberto: false, por: null, desde: null, periodo: null },
      pedidos: { total: ativos.length, aguardando: aguardando.length, preparo: ativos.filter((p) => p.etapa === 'preparo').length, pronto: ativos.filter((p) => p.etapa === 'pronto').length, entrega: ativos.filter((p) => p.etapa === 'entrega').length },
      entregas: { naRua: naRua.length, entregadores: new Set(naRua.map((p) => p.entregador_id)).size },
    },
    emAndamento: ativos.slice(0, 12).map((p) => ({
      numero: p.numero,
      canal: p.canal,
      onde: p.canal === 'salao' ? `Mesa ${p.mesa}` : p.canal === 'delivery' ? 'Delivery' : p.canal === 'retirada' ? 'Retirada' : 'Balcão',
      quem: p.clienteNome ?? p.criadoPor ?? '',
      itens: p.itens.filter((i) => i.quantidade > i.quantidadeCancelada).map((i) => `${i.quantidade - i.quantidadeCancelada}x ${i.descricao}`).join(', '),
      valor: veFinanceiro(ator) ? p.total : null,
      etapa: p.etapa,
      desde: p.preparoEm ?? p.criadoEm,
    })),
    alertas,
    ocultos: await avisosOcultos(db, ator.id, instante),
  };
  if (!veFinanceiro(ator)) return { ...operacional, financeiro: null };

  const [vendasPeriodo, contas, financeiras, aReceber, receb2, difCaixa, devem, remuneracao] = await Promise.all([
    vendasDoPeriodo(db, chave, instante, livre),
    listarContasPagar(db, ator, instante),
    listarContasFinanceiras(db, ator),
    db
      .selectFrom('conta_receber as c')
      .leftJoin('conta_receber_recebimento as r', 'r.conta_receber_id', 'c.id')
      .select(['c.id', 'c.valor_centavos', sql<number>`coalesce(sum(r.valor_centavos), 0)::int`.as('recebido')])
      .groupBy('c.id')
      .execute(),
    recebiveis(db, instante),
    db.selectFrom('turno_caixa').select('id').where('fechado_em', 'is not', null).where('reconhecido_em', 'is', null).where(sql<boolean>`encontrado_centavos <> esperado_centavos`).execute(),
    // O que os entregadores ainda devem ao restaurante (pendências por pagamento, FIN-044).
    db
      .selectFrom('pagamento as pg')
      .select(sql<number>`coalesce(sum(pg.valor_centavos - coalesce((select sum(ri.valor_centavos) from repasse_item ri where ri.pagamento_id = pg.id), 0)), 0)::int`.as('v'))
      .where('pg.destino', '=', 'entregador')
      .where('pg.reverte_id', 'is', null)
      .where((eb) => eb.not(eb.exists(eb.selectFrom('pagamento as r').select('r.id').whereRef('r.reverte_id', '=', 'pg.id'))))
      .executeTakeFirstOrThrow(),
    // Remuneração a pagar nos períodos abertos: entregas concluídas pela taxa calculada + ajustes − pagos.
    db
      .selectFrom('periodo_entregador as pe')
      .select(
        sql<number>`coalesce(sum(
          coalesce((select sum(p.taxa_calculada_centavos) from pedido p where p.periodo_entregador_id = pe.id and p.etapa = 'concluido'), 0)
          + coalesce((select sum(r.valor_centavos) from remuneracao_lancamento r where r.periodo_id = pe.id and r.tipo = 'ajuste'), 0)
          - coalesce((select sum(r.valor_centavos) from remuneracao_lancamento r where r.periodo_id = pe.id and r.tipo = 'pagamento'), 0)
        ), 0)::int`.as('v'),
      )
      .where('pe.encerrado_em', 'is', null)
      .executeTakeFirstOrThrow(),
  ]);
  const hoje = horaLocal(instante).data;
  const limite = somarDias(hoje, 7);
  const abertas = contas.filter((c) => c.restante > 0);
  const vencidas = abertas.filter((c) => c.vencida);
  const proximas = abertas.filter((c) => !c.vencida && c.vencimento <= limite);
  const ultimaInformada = financeiras
    .map((c) => c.ultimoInformado)
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.em.getTime() - a.em.getTime())[0];
  if (vencidas.length) alertas.push({ tipo: 'contas', titulo: `${vencidas.length} ${vencidas.length === 1 ? 'conta vencida' : 'contas vencidas'}`, texto: vencidas.slice(0, 2).map((c) => c.fornecedor).join(', '), para: '/financeiro', itens: vencidas.map((c) => c.id) });
  if (difCaixa.length) alertas.push({ tipo: 'caixa', titulo: `${difCaixa.length} ${difCaixa.length === 1 ? 'fechamento de caixa' : 'fechamentos de caixa'} com diferença`, texto: 'Esperando a sua ciência.', para: '/caixa', itens: difCaixa.map((t) => t.id) });
  const atrasados = receb2.filter((x) => x.atrasado);
  if (atrasados.length) alertas.push({ tipo: 'maquininha', titulo: 'Repasse da maquininha atrasado', texto: `${atrasados.length} ${atrasados.length === 1 ? 'venda' : 'vendas'} passaram do prazo.`, para: '/financeiro', itens: atrasados.map((x) => x.id) });
  if (devem.v > 0) alertas.push({ tipo: 'entregadores', titulo: 'Entregadores com valor a devolver', texto: `${(devem.v / 100).toFixed(2).replace('.', ',')} ainda com eles.`, para: '/entregas', itens: [`valor:${devem.v}`] });

  return {
    ...operacional,
    financeiro: {
      periodo: {
        ...vendasPeriodo,
        aReceber: aReceber.reduce((t, c) => t + Math.max(0, c.valor_centavos - c.recebido), 0),
        // Pedidos e mesas em andamento ainda não pagos (a mesa sem a taxa de serviço).
        emAberto: emAbertoAgora(emAndamento),
        remuneracaoAPagar: Math.max(0, remuneracao.v),
        entregadoresDevem: devem.v,
      },
      contas: {
        vencidas: vencidas.map((c) => ({ fornecedor: c.fornecedor, descricao: c.descricao, valor: c.restante, vencimento: c.vencimento, boleto: !!c.linhaDigitavel, linhaDigitavel: c.linhaDigitavel ?? null })),
        proximas: proximas.map((c) => ({ fornecedor: c.fornecedor, descricao: c.descricao, valor: c.restante, vencimento: c.vencimento, boleto: !!c.linhaDigitavel, linhaDigitavel: c.linhaDigitavel ?? null })),
        // FIN-017, REL-006: as vencidas continuam no total.
        total: [...vencidas, ...proximas].reduce((t, c) => t + c.restante, 0),
        ate: limite,
      },
      projecao: {
        saldoCalculado: financeiras.reduce((t, c) => t + c.saldoCalculado, 0),
        informado: ultimaInformada ? { valor: financeiras.filter((c) => c.ultimoInformado).reduce((t, c) => t + (c.ultimoInformado?.valor ?? 0), 0), por: ultimaInformada.por, em: ultimaInformada.em } : null,
      },
    },
  };
}

/**
 * Só as vendas de um período do Início (faturamento, turnos, canais, recebimentos, despesas e barras),
 * sem pedidos, contas e saldos: é o que muda ao trocar de período ou escolher outras datas.
 */
export async function vendasDoPeriodo(db: Kysely<Database>, chave: ChavePeriodo, instante = new Date(), livre?: { de: string; ate: string }) {
  const j = janela(chave, instante, livre);
  const [{ vendas, ajustes }, anterior, receb, despesas] = await Promise.all([
    vendasEntre(db, j.inicio, j.fim),
    vendasEntre(db, j.anterior.inicio, j.anterior.fim),
    recebimentosEntre(db, j.inicio, j.fim),
    despesasEntre(db, j.de, j.ate),
  ]);
  const r = resumir(vendas, ajustes);
  const ant = resumir(anterior.vendas, anterior.ajustes);
  return {
    chave,
    de: j.de,
    ate: somarDias(j.ate, -1),
    faturamento: r.faturamento,
    pedidos: r.pedidos,
    anterior: { faturamento: ant.faturamento, rotulo: j.anterior.rotulo },
    turnos: r.turnos,
    canais: r.canais,
    recebimentos: receb,
    despesas: despesas.total,
    pedidosPorCanal: r.pedidosPorCanal,
    barras: barras(chave, j, vendas, instante),
  };
}

/** Início, só as vendas do período (REL-004: com "Ver financeiro e relatórios"). */
export async function painelVendas(db: Kysely<Database>, ator: Ator, chave: ChavePeriodo, instante = new Date(), livre?: { de: string; ate: string }) {
  exigirFinanceiro(ator);
  return vendasDoPeriodo(db, chave, instante, livre);
}

function emAbertoAgora(pedidos: Awaited<ReturnType<typeof pedidosEmAndamento>>): number {
  let total = 0;
  const comandas = new Map<string, { total: number; pago: number }>();
  for (const p of pedidos) {
    if (p.etapa === 'recusado' || p.etapa === 'cancelado') continue;
    if (p.comandaId) {
      const c = comandas.get(p.comandaId) ?? { total: 0, pago: p.pago };
      c.total += p.total;
      comandas.set(p.comandaId, c);
    } else total += Math.max(0, p.total - p.pago);
  }
  for (const c of comandas.values()) total += Math.max(0, c.total - c.pago);
  return total;
}

// ── Relatórios (REL-005) ───────────────────────────────────────────────────

export const periodoSchema = z.object({ de: z.iso.date(), ate: z.iso.date() }).refine((p) => p.de <= p.ate, { message: 'A data inicial vem antes da final' });

/** Vendas do período, por dia ou por semana, com o período anterior do mesmo tamanho. */
export async function relatorioVendas(db: Kysely<Database>, ator: Ator, entrada: { de: string; ate: string; agrupar: 'dia' | 'semana' }) {
  exigirFinanceiro(ator);
  const { de, ate } = periodoSchema.parse(entrada);
  const fimEx = somarDias(ate, 1);
  const dias = Math.round((Date.parse(fimEx) - Date.parse(de)) / 86_400_000);
  const [{ vendas, ajustes }, anterior, receb, despesas] = await Promise.all([
    vendasEntre(db, inicioDoDia(de), inicioDoDia(fimEx)),
    vendasEntre(db, inicioDoDia(somarDias(de, -dias)), inicioDoDia(de)),
    recebimentosEntre(db, inicioDoDia(de), inicioDoDia(fimEx)),
    despesasEntre(db, de, fimEx),
  ]);
  const passo = entrada.agrupar === 'semana' ? 7 : 1;
  const linhas = [];
  for (let d = de; d < fimEx; d = somarDias(d, passo)) {
    const fimLinha = somarDias(d, passo) < fimEx ? somarDias(d, passo) : fimEx;
    const dentro = (x: Date) => {
      const dia = horaLocal(x).data;
      return dia >= d && dia < fimLinha;
    };
    const r = resumir(vendas.filter((v) => dentro(v.concluidaEm)), ajustes.filter((a) => dentro(a.em)));
    linhas.push({
      rotulo: passo === 1 ? `${DIAS[diaSemana(d)]} ${ddmm(d)}` : `${ddmm(d)} a ${ddmm(somarDias(fimLinha, -1))}`,
      pedidos: r.pedidos,
      almoco: r.turnos.almoco.valor,
      noite: r.turnos.noite.valor,
      fora: r.turnos.fora.valor,
      total: r.faturamento,
    });
  }
  const total = resumir(vendas, ajustes);
  return {
    de,
    ate,
    faturamento: total.faturamento,
    pedidos: total.pedidos,
    anterior: resumir(anterior.vendas, anterior.ajustes).faturamento,
    turnos: total.turnos,
    canais: total.canais,
    despesas: despesas.total,
    recebimentos: receb,
    linhas,
    maisVendidos: maisVendidos(vendas),
  };
}

/** Caixa por turno: fechamentos do período com esperado, contado, diferença e movimentos. */
export async function relatorioCaixa(db: Kysely<Database>, ator: Ator, entrada: { de: string; ate: string }) {
  exigirFinanceiro(ator);
  const { de, ate } = periodoSchema.parse(entrada);
  const turnos = await db
    .selectFrom('turno_caixa as t')
    .innerJoin('pessoa as a', 'a.id', 't.aberto_por')
    .leftJoin('movimento_caixa as m', 'm.turno_id', 't.id')
    .select([
      't.id',
      't.periodo',
      't.aberto_em',
      't.fechado_em',
      'a.nome',
      't.fundo_contado_centavos',
      't.esperado_centavos',
      't.encontrado_centavos',
      't.motivo_diferenca',
      't.justificativa_fechamento',
      't.reconhecido_em',
      sql<number>`coalesce(sum(m.valor_centavos) filter (where m.tipo = 'venda'), 0)::int`.as('vendas'),
      sql<number>`coalesce(-sum(m.valor_centavos) filter (where m.tipo = 'sangria'), 0)::int`.as('sangrias'),
      sql<number>`coalesce(-sum(m.valor_centavos) filter (where m.tipo = 'despesa'), 0)::int`.as('despesas'),
      sql<number>`coalesce(sum(m.valor_centavos) filter (where m.tipo = 'devolucao_entregador'), 0)::int`.as('entregadores'),
    ])
    .where('t.aberto_em', '>=', inicioDoDia(de))
    .where('t.aberto_em', '<', inicioDoDia(somarDias(ate, 1)))
    .groupBy(['t.id', 'a.nome'])
    .orderBy('t.aberto_em', 'desc')
    .execute();
  return {
    turnos: turnos.map((t) => ({
      id: t.id,
      periodo: t.periodo,
      abertoEm: t.aberto_em,
      fechadoEm: t.fechado_em,
      operador: t.nome,
      fundo: t.fundo_contado_centavos,
      vendasDinheiro: t.vendas,
      sangrias: t.sangrias,
      despesas: t.despesas,
      entregadores: t.entregadores,
      esperado: t.esperado_centavos,
      contado: t.encontrado_centavos,
      diferenca: t.encontrado_centavos === null || t.esperado_centavos === null ? null : t.encontrado_centavos - t.esperado_centavos,
      motivo: t.motivo_diferenca,
      justificativa: t.justificativa_fechamento,
      reconhecido: !!t.reconhecido_em,
    })),
  };
}

/** Entregadores: entregas do período, remuneração devida e paga, e o que ainda devem. */
export async function relatorioEntregadores(db: Kysely<Database>, ator: Ator, entrada: { de: string; ate: string }) {
  exigirFinanceiro(ator);
  const { de, ate } = periodoSchema.parse(entrada);
  const inicio = inicioDoDia(de);
  const fim = inicioDoDia(somarDias(ate, 1));
  const pessoas = await db.selectFrom('pessoa').select(['id', 'nome']).where(eb => eb.or([eb('perfil', '=', 'entregador'), eb('escala', 'is not', null)])).orderBy('nome').execute();
  const [entregas, ajustes, pagos, pend] = await Promise.all([
    db
      .selectFrom('pedido')
      .select(['entregador_id', sql<number>`count(*)::int`.as('n'), sql<number>`coalesce(sum(taxa_calculada_centavos), 0)::int`.as('remuneracao')])
      .where('canal', '=', 'delivery')
      .where('etapa', '=', 'concluido')
      .where('concluido_em', '>=', inicio)
      .where('concluido_em', '<', fim)
      .groupBy('entregador_id')
      .execute(),
    db
      .selectFrom('remuneracao_lancamento as r')
      .innerJoin('periodo_entregador as pe', 'pe.id', 'r.periodo_id')
      .select(['pe.entregador_id', sql<number>`coalesce(sum(r.valor_centavos), 0)::int`.as('v')])
      .where('r.tipo', '=', 'ajuste')
      .where('r.lancado_em', '>=', inicio)
      .where('r.lancado_em', '<', fim)
      .groupBy('pe.entregador_id')
      .execute(),
    db
      .selectFrom('remuneracao_lancamento as r')
      .innerJoin('periodo_entregador as pe', 'pe.id', 'r.periodo_id')
      .select(['pe.entregador_id', sql<number>`coalesce(sum(r.valor_centavos), 0)::int`.as('v')])
      .where('r.tipo', '=', 'pagamento')
      .where('r.lancado_em', '>=', inicio)
      .where('r.lancado_em', '<', fim)
      .groupBy('pe.entregador_id')
      .execute(),
    db
      .selectFrom('pagamento as pg')
      .leftJoin('repasse_item as ri', 'ri.pagamento_id', 'pg.id')
      .select(['pg.entregador_id', 'pg.id', 'pg.valor_centavos', sql<number>`coalesce(sum(ri.valor_centavos), 0)::int`.as('repassado')])
      .where('pg.destino', '=', 'entregador')
      .where('pg.reverte_id', 'is', null)
      .where((eb) => eb.not(eb.exists(eb.selectFrom('pagamento as r').select('r.id').whereRef('r.reverte_id', '=', 'pg.id'))))
      .groupBy('pg.id')
      .execute(),
  ]);
  return {
    entregadores: pessoas.map((p) => {
      const e = entregas.find((x) => x.entregador_id === p.id);
      return {
        id: p.id,
        nome: p.nome,
        entregas: e?.n ?? 0,
        remuneracao: (e?.remuneracao ?? 0) + (ajustes.find((x) => x.entregador_id === p.id)?.v ?? 0),
        pago: pagos.find((x) => x.entregador_id === p.id)?.v ?? 0,
        // Pendência de hoje, de qualquer período (FIN-044).
        deve: pend.filter((x) => x.entregador_id === p.id).reduce((t, x) => t + Math.max(0, x.valor_centavos - x.repassado), 0),
      };
    }),
  };
}

/** Serviço e gorjeta (FIN-059, FIN-060): cobrado e recebido no período, repassado e disponível hoje. */
export async function relatorioServico(db: Kysely<Database>, ator: Ator, entrada: { de: string; ate: string }) {
  exigirFinanceiro(ator);
  const { de, ate } = periodoSchema.parse(entrada);
  const inicio = inicioDoDia(de);
  const fim = inicioDoDia(somarDias(ate, 1));
  // O serviço de conta com a taxa removida não conta como recebido (FIN-063), como no repasse.
  const recebido = await db
    .selectFrom('pagamento as pg')
    .leftJoin('comanda as c', 'c.id', 'pg.comanda_id')
    .leftJoin('pedido as pe', 'pe.id', 'pg.pedido_id')
    .select([
      sql<number>`coalesce(sum(pg.servico_centavos) filter (where coalesce(c.servico_removido_em, pe.servico_removido_em) is null), 0)::int`.as('servico'),
      sql<number>`coalesce(sum(pg.gorjeta_centavos), 0)::int`.as('gorjeta'),
    ])
    .where('pg.ocorrido_em', '>=', inicio)
    .where('pg.ocorrido_em', '<', fim)
    .executeTakeFirstOrThrow();
  const repassado = await db
    .selectFrom('repasse_funcionario as r')
    .innerJoin('pessoa', 'pessoa.id', 'r.pessoa_id')
    .select(['r.categoria', 'pessoa.nome', sql<number>`sum(r.valor_centavos)::int`.as('v')])
    .where('r.lancado_em', '>=', inicio)
    .where('r.lancado_em', '<', fim)
    .groupBy(['r.categoria', 'pessoa.nome'])
    .execute();
  const disp = await disponivelParaRepasse(db);
  const cat = (c: 'servico' | 'gorjeta') => ({
    recebidoNoPeriodo: recebido[c],
    repassadoNoPeriodo: repassado.filter((r) => r.categoria === c).reduce((t, r) => t + r.v, 0),
    porPessoa: repassado.filter((r) => r.categoria === c).map((r) => ({ nome: r.nome, valor: r.v })),
    disponivelHoje: disp[c].disponivel,
  });
  return { servico: cat('servico'), gorjeta: cat('gorjeta') };
}
