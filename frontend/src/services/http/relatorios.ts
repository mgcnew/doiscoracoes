import type { RelatoriosService } from '../contracts/relatorios';
import type { ReportKey, ReportPeriod, RelatoriosExtras } from '@/domain/relatorios';
import { api } from './client';

/** Como o backend devolve (`backend/src/relatorios`). Valores em centavos. */
interface VendasApi {
  de: string;
  ate: string;
  faturamento: number;
  pedidos: number;
  anterior: number;
  despesas: number;
  recebimentos: Array<{ meio: string; valor: number }>;
  linhas: Array<{ rotulo: string; pedidos: number; almoco: number; noite: number; fora: number; total: number }>;
  maisVendidos: Array<{ descricao: string; quantidade: number; total: number }>;
}

const FUSO = 'America/Sao_Paulo';
const hojeIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(new Date());
const somarDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const reais = (c: number) => c / 100;
const quando = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(', ', ' ').replace(':', 'h');

function periodos(): Record<ReportKey, { de: string; ate: string; label: string; prev: string; agrupar: 'dia' | 'semana' }> {
  const hoje = hojeIso();
  const dow = (new Date(`${hoje}T12:00:00Z`).getUTCDay() + 6) % 7;
  return {
    semana: { de: somarDias(hoje, -dow), ate: hoje, label: 'Esta semana', prev: 'a semana anterior', agrupar: 'dia' },
    mes: { de: `${hoje.slice(0, 7)}-01`, ate: hoje, label: 'Este mês', prev: 'o período anterior', agrupar: 'semana' },
  };
}

async function extras(de: string, ate: string): Promise<RelatoriosExtras> {
  const q = `de=${de}&ate=${ate}`;
  const [caixa, ent, serv] = await Promise.all([
    api<{ turnos: Array<{ abertoEm: string; operador: string; vendasDinheiro: number; sangrias: number; despesas: number; esperado: number | null; contado: number | null; diferenca: number | null; justificativa: string | null; reconhecido: boolean }> }>('GET', `/relatorios/caixa?${q}`),
    api<{ entregadores: Array<{ nome: string; entregas: number; remuneracao: number; pago: number; deve: number }> }>('GET', `/relatorios/entregadores?${q}`),
    api<Record<'servico' | 'gorjeta', { recebidoNoPeriodo: number; repassadoNoPeriodo: number; disponivelHoje: number; porPessoa: Array<{ nome: string; valor: number }> }>>('GET', `/relatorios/servico?${q}`),
  ]);
  const cat = (c: (typeof serv)['servico']) => ({ recebido: reais(c.recebidoNoPeriodo), repassado: reais(c.repassadoNoPeriodo), disponivel: reais(c.disponivelHoje), porPessoa: c.porPessoa.map((p) => ({ nome: p.nome, valor: reais(p.valor) })) });
  const r = (v: number | null) => (v === null ? null : reais(v));
  return {
    caixa: caixa.turnos.map((t) => ({ quando: quando(t.abertoEm), operador: t.operador, vendas: reais(t.vendasDinheiro), sangrias: reais(t.sangrias), despesas: reais(t.despesas), esperado: r(t.esperado), contado: r(t.contado), diferenca: r(t.diferenca), justificativa: t.justificativa, reconhecido: t.reconhecido })),
    entregadores: ent.entregadores.map((e) => ({ nome: e.nome, entregas: e.entregas, remuneracao: reais(e.remuneracao), pago: reais(e.pago), deve: reais(e.deve) })),
    servico: { servico: cat(serv.servico), gorjeta: cat(serv.gorjeta) },
  };
}

async function vendas(chave: ReportKey): Promise<ReportPeriod> {
  const p = periodos()[chave];
  const [v, x] = await Promise.all([api<VendasApi>('GET', `/relatorios/vendas?de=${p.de}&ate=${p.ate}&agrupar=${p.agrupar}`), extras(p.de, p.ate)]);
  return {
    label: p.label,
    sub: `De ${ddmm(p.de)} a ${ddmm(p.ate)}. Faturamento pela conclusão do pedido; recebido pela confirmação do pagamento.`,
    fat: reais(v.faturamento),
    prev: reais(v.anterior),
    prevLabel: p.prev,
    aberto: 0,
    recebido: reais(v.recebimentos.reduce((t, r) => t + r.valor, 0)),
    desp: reais(v.despesas),
    pedidos: v.pedidos,
    tableTitle: chave === 'semana' ? 'Faturamento por dia' : 'Faturamento por semana',
    colLabel: chave === 'semana' ? 'Dia' : 'Semana',
    rows: v.linhas.map((l) => [l.rotulo, l.pedidos, reais(l.almoco), reais(l.total)]),
    receb: v.recebimentos.map((r) => [r.meio, reais(r.valor)]),
    top: v.maisVendidos.map((m) => [m.descricao, m.quantidade, reais(m.total)]),
    extras: x,
  };
}

export const httpRelatorios: RelatoriosService = {
  async getRelatorios() {
    const [semana, mes] = await Promise.all([vendas('semana'), vendas('mes')]);
    return { semana, mes };
  },
};
