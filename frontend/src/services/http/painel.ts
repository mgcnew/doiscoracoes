import type { PainelService } from '../contracts/painel';
import type { Alert, AvisoOculto, BarKind, LiveOrder, PainelData, PeriodKey, SalesPeriod } from '@/domain/painel';
import { api } from './client';

/** Como o backend devolve (`backend/src/relatorios`). Valores em centavos. */
interface PeriodoApi {
  chave: PeriodKey | 'outro';
  de: string;
  ate: string;
  faturamento: number;
  pedidos: number;
  anterior: { faturamento: number; rotulo: string };
  turnos: Record<'almoco' | 'noite' | 'fora', { valor: number; pedidos: number }>;
  pedidosPorCanal: { mesa: number; balcao: number; delivery: number };
  recebimentos: Array<{ meio: string; valor: number }>;
  despesas: number;
  emAberto: number;
  remuneracaoAPagar: number;
  barras: Array<{ rotulo: string; valor: number | null; tipo: 'valor' | 'agora' | 'futuro' }>;
}
interface ContaApi {
  fornecedor: string;
  descricao: string | null;
  valor: number;
  vencimento: string;
  boleto: boolean;
  linhaDigitavel?: string | null;
}
interface PainelApi {
  agora: {
    horario: { aberto: boolean; turno: { nome: string; ate: string } | null; motivo: string | null };
    caixa: { aberto: boolean; por: string | null; desde: string | null };
    pedidos: { total: number; aguardando: number; preparo: number; pronto: number; entrega: number };
    entregas: { naRua: number; entregadores: number };
  };
  emAndamento: Array<{ numero: number; onde: string; quem: string; itens: string; valor: number | null; etapa: string; desde: string }>;
  alertas: Array<{ tipo: string; titulo: string; texto: string; para: string; itens?: string[] }>;
  ocultos?: AvisoOculto[];
  financeiro: null | {
    periodo: PeriodoApi;
    contas: { vencidas: ContaApi[]; proximas: ContaApi[]; total: number; ate: string };
    projecao: { saldoCalculado: number; informado: { valor: number; por: string; em: string } | null };
  };
}

const FUSO = 'America/Sao_Paulo';
const hora = (iso: string | Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', 'h');
const dia = (d: string | Date) => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(new Date(d));
/** "14h47" se for hoje; "02/12, 14h47" se for outro dia (caixa esquecido aberto). */
const quando = (iso: string) => (dia(iso) === dia(new Date()) ? hora(iso) : `${ddmm(dia(iso))}, ${hora(iso)}`);
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const reais = (c: number) => c / 100;
const hhmm = (t: string) => t.replace(':00', 'h').replace(':', 'h');
const ROTULO: Record<PeriodKey | 'outro', string> = { hoje: 'Hoje', ontem: 'Ontem', semana: 'Esta semana', mes: 'Este mês', outro: 'Outras datas' };
const ETAPA: Record<string, { texto: string; tone: LiveOrder['tone'] }> = {
  aguardando: { texto: 'Aguardando confirmação', tone: 'warning' },
  preparo: { texto: 'Em preparo', tone: 'info' },
  pronto: { texto: 'Pronto', tone: 'success' },
  entrega: { texto: 'Na rua', tone: 'neutral' },
};
const ALERTA: Record<string, Pick<Alert, 'icon' | 'tone'>> = {
  pedidos: { icon: 'pedidos', tone: 'warning' },
  estoque: { icon: 'estoque', tone: 'warning' },
  validade: { icon: 'estoque', tone: 'danger' },
  contas: { icon: 'alerta', tone: 'danger' },
  caixa: { icon: 'caixa', tone: 'warning' },
  maquininha: { icon: 'cartao', tone: 'warning' },
  entregadores: { icon: 'entregas', tone: 'warning' },
  whatsapp: { icon: 'celular', tone: 'danger' },
};

function periodo(p: Omit<PeriodoApi, 'remuneracaoAPagar'> | null, chave: PeriodKey | 'outro'): SalesPeriod {
  const sub = p ? (p.de === p.ate ? `${chave === 'outro' ? 'Dia' : ROTULO[chave]} ${ddmm(p.de)}` : `De ${ddmm(p.de)} a ${ddmm(p.ate)}`) : ROTULO[chave];
  const variacao = p && p.anterior.faturamento > 0 ? Math.round((p.faturamento / p.anterior.faturamento - 1) * 1000) / 10 : null;
  // Outras datas: o servidor escolhe hora (um dia), dia (até 14 dias) ou semana; aqui segue o mesmo corte.
  const diasLivre = p && chave === 'outro' ? Math.round((Date.parse(p.ate) - Date.parse(p.de)) / 86_400_000) + 1 : 0;
  const unit = chave === 'mes' || diasLivre > 14 ? 'semana' : chave === 'semana' || diasLivre > 1 ? 'dia' : 'hora';
  const KIND: Record<string, BarKind> = { valor: 'value', agora: 'now', futuro: 'future' };
  return {
    key: chave,
    label: ROTULO[chave],
    subtitle: sub,
    short: ROTULO[chave].toLowerCase(),
    faturamento: reais(p?.faturamento ?? 0),
    pedidos: p?.pedidos ?? 0,
    comparacao: variacao === null ? '—' : `${variacao >= 0 ? '+' : ''}${String(variacao).replace('.', ',')}%`,
    comparacaoTexto: p ? `sobre ${p.anterior.rotulo}` : '',
    turnos: p
      ? [
          { nome: 'Almoço', sub: 'restaurante', valor: reais(p.turnos.almoco.valor), pedidos: p.turnos.almoco.pedidos },
          { nome: 'Noite', sub: 'pizzaria', valor: reais(p.turnos.noite.valor), pedidos: p.turnos.noite.pedidos },
          ...(p.turnos.fora.valor ? [{ nome: 'Fora do horário', sub: '', valor: reais(p.turnos.fora.valor), pedidos: p.turnos.fora.pedidos }] : []),
        ]
      : [],
    recebimentos: (p?.recebimentos ?? []).map((r) => ({ forma: r.meio, valor: reais(r.valor) })),
    emAberto: reais(p?.emAberto ?? 0),
    canais: p?.pedidosPorCanal ?? { mesa: 0, balcao: 0, delivery: 0 },
    despesas: reais(p?.despesas ?? 0),
    chartTitle: unit === 'hora' ? 'Vendas por hora' : unit === 'dia' ? 'Vendas por dia' : 'Vendas por semana',
    chartNote: '',
    bands: unit === 'hora',
    unit,
    bars: (p?.barras ?? []).map((b) => ({ label: b.rotulo, labelShort: unit === 'hora' ? b.rotulo.replace('h', '') : (b.rotulo.split(' ')[0] ?? b.rotulo), value: b.valor === null ? null : reais(b.valor), kind: KIND[b.tipo] ?? 'value' })),
  };
}

/** `/painel/vendas`: o período sem o que é de agora (em aberto, remuneração), que vem com o painel. */
type VendasApi = Omit<PeriodoApi, 'emAberto' | 'remuneracaoAPagar'>;
/** Pedidos ainda não pagos agora: igual em qualquer período, vem do painel de hoje. */
let emAbertoAgora = 0;

async function carregar(): Promise<PainelData> {
  // Só hoje: os outros períodos vêm por `/painel/vendas` quando a pessoa clica (bem mais leve).
  const base = await api<PainelApi>('GET', '/painel?periodo=hoje');
  emAbertoAgora = base.financeiro?.periodo.emAberto ?? 0;
  const a = base.agora;
  const agora = new Date();
  const h = Number(new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: 'numeric', hourCycle: 'h23' }).format(agora));
  const f = base.financeiro;
  const linha = (c: ContaApi) => ({ fornecedor: c.fornecedor, descricao: `${c.descricao ?? ''}${c.descricao ? ', ' : ''}vence ${ddmm(c.vencimento)}`, valor: reais(c.valor), boleto: c.boleto, linhaDigitavel: c.linhaDigitavel ?? undefined });
  return {
    saudacao: h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite',
    dataHora: new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, weekday: 'long', day: 'numeric', month: 'long' }).format(agora) + `, ${hora(agora)}`,
    agora: {
      pizzariaAberta: {
        titulo: a.horario.aberto ? `Aberto até ${hhmm(a.horario.turno?.ate ?? '')}` : 'Fechado agora',
        detalhe: a.horario.aberto ? `Turno ${a.horario.turno?.nome.toLowerCase() ?? ''}` : (a.horario.motivo ?? 'Fora do horário de funcionamento'),
        detalheCurto: a.horario.aberto ? (a.horario.turno?.nome ?? '') : 'fora do horário',
      },
      caixa: {
        titulo: a.caixa.aberto ? 'Caixa aberto' : 'Caixa fechado',
        tituloCurto: a.caixa.aberto ? 'Caixa aberto' : 'Caixa fechado',
        detalhe: a.caixa.aberto && a.caixa.desde ? `${a.caixa.por}, desde ${quando(a.caixa.desde)}` : 'Ninguém abriu o caixa',
        detalheCurto: a.caixa.aberto ? (a.caixa.por ?? '') : '—',
      },
      pedidos: { titulo: `${a.pedidos.total} ${a.pedidos.total === 1 ? 'pedido' : 'pedidos'} em andamento`, detalhe: `${a.pedidos.aguardando} aguardando, ${a.pedidos.preparo} em preparo` },
      entregas: { titulo: `${a.entregas.naRua} na rua`, detalhe: `${a.entregas.entregadores} ${a.entregas.entregadores === 1 ? 'entregador' : 'entregadores'}` },
      taxasAcertar: { total: reais(f?.periodo.remuneracaoAPagar ?? 0), detalhe: 'Remuneração dos entregadores a pagar' },
      atualizadoAs: hora(agora),
    },
    periods: { hoje: periodo(base.financeiro?.periodo ?? null, 'hoje') },
    pipeline: [
      { label: 'Aguardando confirmação', labelShort: 'Aguardando', count: a.pedidos.aguardando, tone: 'warning' },
      { label: 'Em preparo', labelShort: 'Preparo', count: a.pedidos.preparo, tone: 'info' },
      { label: 'Pronto', labelShort: 'Pronto', count: a.pedidos.pronto, tone: 'success' },
      { label: 'Na rua', labelShort: 'Na rua', count: a.pedidos.entrega, tone: 'neutral' },
    ],
    orders: base.emAndamento.map((o) => {
      const min = Math.max(0, Math.floor((Date.now() - Date.parse(o.desde)) / 60_000));
      const e = ETAPA[o.etapa] ?? { texto: o.etapa, tone: 'neutral' as const };
      return { id: String(o.numero), numero: `#${o.numero}`, tipo: o.onde, quem: o.quem, itens: o.itens, valor: reais(o.valor ?? 0), situacao: e.texto, tempo: `há ${min} min`, tempoCurto: `${min} min`, tone: e.tone };
    }),
    ocultos: base.ocultos ?? [],
    alerts: base.alertas.map((x) => ({ tipo: x.tipo, itens: x.itens ?? [], title: x.titulo, text: x.texto, textShort: x.texto, action: 'Ver', to: x.para, ...(ALERTA[x.tipo] ?? { icon: 'alerta', tone: 'warning' }) })),
    bills: {
      ate: f ? ddmm(f.contas.ate) : '',
      ateCurto: f ? ddmm(f.contas.ate) : '',
      groups: f
        ? [
            ...(f.contas.vencidas.length ? [{ title: 'Vencidas', titleShort: 'Vencidas', late: true, rows: f.contas.vencidas.map(linha) }] : []),
            { title: 'Próximos 7 dias', titleShort: '7 dias', late: false, rows: f.contas.proximas.map(linha) },
          ]
        : [],
    },
    projecao: {
      titulo: 'Contas dos próximos 7 dias',
      contasAPagar: reais(f?.contas.total ?? 0),
      saldoInformado: reais(f?.projecao.informado?.valor ?? 0),
      saldoInformadoPor: f?.projecao.informado?.por ?? '—',
      saldoInformadoEm: f?.projecao.informado ? ddmm(new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(new Date(f.projecao.informado.em))) : 'nunca',
      saldoCalculado: reais(f?.projecao.saldoCalculado ?? 0),
    },
    financeiroVisivel: !!f,
  };
}

export const httpPainel: PainelService = {
  getPainel: carregar,
  async getPeriodoPronto(chave) {
    return periodo({ ...(await api<VendasApi>('GET', `/painel/vendas?periodo=${chave}`)), emAberto: emAbertoAgora }, chave);
  },
  async getPeriodo(de, ate) {
    return periodo({ ...(await api<VendasApi>('GET', `/painel/vendas?periodo=outro&de=${de}&ate=${ate}`)), emAberto: emAbertoAgora }, 'outro');
  },
  async informarSaldo(valor) {
    // O saldo informado vai para a conta que recebe o Pix (a conta principal), ou a primeira.
    const { contas } = await api<{ contas: Array<{ id: string; recebePix: boolean }> }>('GET', '/financeiro/contas-financeiras');
    const conta = contas.find((c) => c.recebePix) ?? contas[0];
    if (!conta) throw new Error('Cadastre uma conta em Financeiro, Contas bancárias.');
    await api('POST', `/financeiro/contas-financeiras/${conta.id}/saldo-informado`, { valor: Math.round(valor * 100) });
  },
  async ocultarAvisos(e) {
    return (await api<{ ocultos: AvisoOculto[] }>('PUT', '/avisos/ocultos', { avisos: e.avisos ?? [], mostrar: e.mostrar ?? [] })).ocultos;
  },
};
