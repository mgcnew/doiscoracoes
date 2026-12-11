import type { RelatoriosService } from '../contracts/relatorios';
import type { EntregaDetalhada, PaginaDeLogs, PeriodoRel, ReportPeriod, RelatoriosExtras, VendasDetalhadas } from '@/domain/relatorios';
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
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const reais = (c: number) => c / 100;
const quando = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(', ', ' ').replace(':', 'h');

async function extras(de: string, ate: string): Promise<RelatoriosExtras> {
  const q = `de=${de}&ate=${ate}`;
  const [caixa, ent, serv] = await Promise.all([
    api<{ turnos: Array<{ id: string; abertoEm: string; operador: string; vendasDinheiro: number; sangrias: number; despesas: number; esperado: number | null; contado: number | null; diferenca: number | null; justificativa: string | null; reconhecido: boolean }> }>('GET', `/relatorios/caixa?${q}`),
    api<{ entregadores: Array<{ nome: string; entregas: number; remuneracao: number; pago: number; deve: number }> }>('GET', `/relatorios/entregadores?${q}`),
    api<Record<'servico' | 'gorjeta', { recebidoNoPeriodo: number; repassadoNoPeriodo: number; disponivelHoje: number; porPessoa: Array<{ nome: string; valor: number }> }>>('GET', `/relatorios/servico?${q}`),
  ]);
  const cat = (c: (typeof serv)['servico']) => ({ recebido: reais(c.recebidoNoPeriodo), repassado: reais(c.repassadoNoPeriodo), disponivel: reais(c.disponivelHoje), porPessoa: c.porPessoa.map((p) => ({ nome: p.nome, valor: reais(p.valor) })) });
  const r = (v: number | null) => (v === null ? null : reais(v));
  return {
    caixa: caixa.turnos.map((t) => ({ id: t.id, quando: quando(t.abertoEm), operador: t.operador, vendas: reais(t.vendasDinheiro), sangrias: reais(t.sangrias), despesas: reais(t.despesas), esperado: r(t.esperado), contado: r(t.contado), diferenca: r(t.diferenca), justificativa: t.justificativa, reconhecido: t.reconhecido })),
    entregadores: ent.entregadores.map((e) => ({ nome: e.nome, entregas: e.entregas, remuneracao: reais(e.remuneracao), pago: reais(e.pago), deve: reais(e.deve) })),
    servico: { servico: cat(serv.servico), gorjeta: cat(serv.gorjeta) },
  };
}

/** REL-007: até um mês, uma linha por dia; mais que isso, por semana. */
async function vendas(p: PeriodoRel): Promise<ReportPeriod> {
  const dias = Math.round((Date.parse(p.ate) - Date.parse(p.de)) / 86_400_000) + 1;
  const agrupar = dias <= 31 ? 'dia' : 'semana';
  const [v, x] = await Promise.all([api<VendasApi>('GET', `/relatorios/vendas?de=${p.de}&ate=${p.ate}&agrupar=${agrupar}`), extras(p.de, p.ate)]);
  return {
    label: p.rotulo,
    sub: `${p.de === p.ate ? `Dia ${ddmm(p.de)}` : `De ${ddmm(p.de)} a ${ddmm(p.ate)}`}. Faturamento pela conclusão do pedido; recebido pela confirmação do pagamento.`,
    fat: reais(v.faturamento),
    prev: reais(v.anterior),
    prevLabel: 'o período anterior do mesmo tamanho',
    aberto: 0,
    recebido: reais(v.recebimentos.reduce((t, r) => t + r.valor, 0)),
    desp: reais(v.despesas),
    pedidos: v.pedidos,
    tableTitle: agrupar === 'dia' ? 'Faturamento por dia' : 'Faturamento por semana',
    colLabel: agrupar === 'dia' ? 'Dia' : 'Semana',
    rows: v.linhas.map((l) => [l.rotulo, l.pedidos, reais(l.almoco), reais(l.total)]),
    receb: v.recebimentos.map((r) => [r.meio, reais(r.valor)]),
    top: v.maisVendidos.map((m) => [m.descricao, m.quantidade, reais(m.total)]),
    extras: x,
  };
}

interface VendasDetalhadasApi {
  vendas: Array<Omit<VendasDetalhadas['vendas'][number], 'em'> & { em: string }>;
  cancelados: Array<Omit<VendasDetalhadas['cancelados'][number], 'em'> & { em: string }>;
  produtos: VendasDetalhadas['produtos'];
}

interface CaixaApi {
  turno: {
    id: string;
    periodo: 'dia' | 'noite';
    abertoPor: { nome: string };
    abertoEm: string;
    fechadoEm: string | null;
    fechadoPor: string | null;
    fundoContado: number;
    movimentos: Array<{ id: string; ocorridoEm: string; tipo: string; descricao: string; valor: number; autor: string; revertido: boolean; lancadoDepois: boolean }>;
    esperado: number | null;
    encontrado: number | null;
    primeiraContagem: number | null;
    diferenca: number | null;
    justificativaFechamento: string | null;
    reconhecidoEm: string | null;
  };
  foraDaGaveta: Array<{ nome: string; valor: number }>;
}

export const httpRelatorios: RelatoriosService = {
  async logs(f) {
    const q = new URLSearchParams({
      de: f.periodo.de,
      ate: f.periodo.ate,
      pagina: String(f.pagina),
      ...(f.pessoa && { pessoa: f.pessoa }),
      ...(f.assunto && { assunto: f.assunto }),
      ...(f.busca?.trim() && { busca: f.busca.trim() }),
      ...(f.comMotivo && { comMotivo: 'true' }),
    });
    return api<PaginaDeLogs>('GET', `/relatorios/logs?${q.toString()}`);
  },
  async entregas(p) {
    const r = await api<{ entregas: EntregaDetalhada[] }>('GET', `/relatorios/entregas?de=${p.de}&ate=${p.ate}`);
    return r.entregas.map((e) => ({ ...e, taxa: reais(e.taxa), remuneracao: reais(e.remuneracao), total: reais(e.total), pagamento: e.pagamento.map((x) => ({ ...x, valor: reais(x.valor) })) }));
  },
  async caixa(id) {
    const { turno: t, foraDaGaveta } = await api<CaixaApi>('GET', `/relatorios/caixa/${id}`);
    const r = (v: number | null) => (v === null ? null : reais(v));
    return {
      id: t.id,
      periodo: t.periodo,
      operador: t.abertoPor.nome,
      abertoEm: t.abertoEm,
      fechadoEm: t.fechadoEm,
      fechadoPor: t.fechadoPor,
      fundo: reais(t.fundoContado),
      movimentos: t.movimentos.map((m) => ({ id: m.id, em: m.ocorridoEm, tipo: m.tipo, descricao: m.descricao, valor: reais(m.valor), autor: m.autor, revertido: m.revertido, lancadoDepois: m.lancadoDepois })),
      esperado: r(t.esperado),
      contado: r(t.encontrado),
      primeiraContagem: r(t.primeiraContagem),
      diferenca: r(t.diferenca),
      justificativa: t.justificativaFechamento,
      reconhecido: !!t.reconhecidoEm,
      foraDaGaveta: foraDaGaveta.map((f) => ({ nome: f.nome, valor: reais(f.valor) })),
    };
  },
  periodo: (p) => vendas(p),
  async vendasDetalhadas(p) {
    const r = await api<VendasDetalhadasApi>('GET', `/relatorios/vendas/detalhe?de=${p.de}&ate=${p.ate}`);
    return {
      vendas: r.vendas.map((v) => ({
        ...v,
        itens: v.itens.map((i) => ({ ...i, total: reais(i.total) })),
        desconto: reais(v.desconto),
        entrega: reais(v.entrega),
        valor: reais(v.valor),
        pagamentos: v.pagamentos.map((x) => ({ ...x, valor: reais(x.valor) })),
      })),
      cancelados: r.cancelados.map((c) => ({ ...c, valor: reais(c.valor) })),
      produtos: r.produtos.map((x) => ({ ...x, total: reais(x.total) })),
    };
  },
};
