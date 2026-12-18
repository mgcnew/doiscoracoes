import type { EntregasService, EntregasState, MinhasEntregas } from '../contracts/entregas';
import type { EntregaResumo, Entregador } from '@/domain/entregas';
import { ANTERIORES, ENTREGADORES, PRONTOS } from '@/mocks/entregas';
import { createStore } from './store';
import { mockCaixa } from './caixa';

/**
 * Entregas simuladas com as mesmas regras de conta da API: pendência por pedido, repasse parcial,
 * remuneração paga à parte. Período, ciência e validações completas ficam no backend.
 */
const store = createStore<EntregasState>({ prontos: structuredClone(PRONTOS), entregadores: structuredClone(ENTREGADORES), carregado: true });

/** Recalcula os totais derivados de cada entregador. */
function normalizar(e: Entregador): Entregador {
  const naRua = e.periodo ? e.periodo.entregas.filter((x) => x.etapa === 'entrega') : [];
  const pendenteTotal = e.pendencias.reduce((t, p) => t + p.pendente, 0);
  const pendenteAnterior = e.pendencias.filter((p) => p.anterior).reduce((t, p) => t + p.pendente, 0);
  const periodo = e.periodo && { ...e.periodo, pendente: pendenteTotal - pendenteAnterior };
  return { ...e, periodo, naRua, pendenteTotal, pendenteAnterior };
}

store.set((s) => ({ ...s, entregadores: s.entregadores.map(normalizar) }));

const mudar = (id: string, f: (e: Entregador) => Entregador) =>
  store.set((s) => ({ ...s, entregadores: s.entregadores.map((e) => (e.id === id ? normalizar(f(e)) : e)) }));
const daEntrega = (pedidoId: string) => store.get().entregadores.find((e) => e.periodo?.entregas.some((x) => x.id === pedidoId));
const doPeriodo = (periodoId: string) => store.get().entregadores.find((e) => e.periodo?.id === periodoId);
const nome = (id: string) => store.get().entregadores.find((e) => e.id === id)?.nome ?? id;

function usuarioDaDemo(): string {
  try {
    return window.sessionStorage.getItem('dc.demo.userId') ?? '';
  } catch {
    return '';
  }
}

/** No protótipo, qualquer pessoa sem entregas próprias vê as de Marcos. */
export function minhasDe(userId: string): MinhasEntregas {
  const s = store.get();
  const e = s.entregadores.find((x) => x.id === userId) ?? s.entregadores.find((x) => x.id === 'marcos') ?? s.entregadores[0];
  if (!e) throw new Error('Nenhum entregador na demonstração');
  return { ...e, anteriores: ANTERIORES[e.id] ?? [] };
}

export const mockEntregas: EntregasService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async minhas() {
    return minhasDe(usuarioDaDemo());
  },
  async enviar(pedidoId, entregadorId) {
    const p = store.get().prontos.find((x) => x.id === pedidoId);
    if (!p) throw new Error('Pedido não está pronto');
    store.set((s) => ({ ...s, prontos: s.prontos.filter((x) => x.id !== pedidoId) }));
    mudar(entregadorId, (e) => {
      const periodo = e.periodo ?? { id: `p-${e.id}`, desde: 'Agora', pendenciasAnteriores: 0, cienciaPor: null, entregas: [], quantidadeEntregas: 0, remuneracao: { entregas: 0, ajustes: [], devida: 0, paga: 0, aPagar: 0 }, pendente: 0, encerradoEm: null, justificativa: null, repasses: [], fundo: [] };
      return { ...e, periodo: { ...periodo, entregas: [...periodo.entregas, { ...p, etapa: 'entrega', hora: 'saiu 20h41' }] } };
    });
  },
  async voltou(pedidoId) {
    const dono = daEntrega(pedidoId);
    const ent = dono?.periodo?.entregas.find((x) => x.id === pedidoId);
    if (!dono || !ent) throw new Error('Pedido não está na rua');
    mudar(dono.id, (e) => ({ ...e, periodo: e.periodo && { ...e.periodo, entregas: e.periodo.entregas.filter((x) => x.id !== pedidoId) } }));
    store.set((s) => ({ ...s, prontos: [...s.prontos, { ...ent, etapa: 'pronto', hora: '', saiuAntes: true }] }));
  },
  async trocarEntregador(pedidoId, d) {
    const dono = daEntrega(pedidoId);
    const ent = dono?.periodo?.entregas.find((x) => x.id === pedidoId);
    if (!dono || !ent) throw new Error('Pedido não está na rua');
    mudar(dono.id, (e) => ({ ...e, periodo: e.periodo && { ...e.periodo, entregas: e.periodo.entregas.filter((x) => x.id !== pedidoId) } }));
    mudar(d.entregadorId, (e) => {
      const periodo = e.periodo ?? { id: `p-${e.id}`, desde: 'Agora', pendenciasAnteriores: 0, cienciaPor: null, entregas: [], quantidadeEntregas: 0, remuneracao: { entregas: 0, ajustes: [], devida: 0, paga: 0, aPagar: 0 }, pendente: 0, encerradoEm: null, justificativa: null, repasses: [], fundo: [] };
      return { ...e, periodo: { ...periodo, entregas: [...periodo.entregas, ent] } };
    });
  },
  async concluir(pedidoId, pagamento) {
    const dono = daEntrega(pedidoId);
    const ent = dono?.periodo?.entregas.find((x) => x.id === pedidoId);
    if (!dono || !ent) throw new Error('Pedido não está na rua');
    if (ent.falta > 0 && !pagamento) throw new Error('Diga como o cliente pagou');
    const pendentes = (pagamento ?? []).flatMap(parte => {
      if (parte.meio !== 'dinheiro' && !(parte.meio === 'pix' && parte.destinoPix === 'entregador')) return [];
      return [{ pagamentoId: parte.chave, pedido: ent.numero, meio: parte.meio, valor: parte.valor, pendente: parte.valor, anterior: false }];
    });
    mudar(dono.id, (e) => {
      const p = e.periodo;
      if (!p) return e;
      const r = p.remuneracao;
      return {
        ...e,
        pendencias: [...e.pendencias, ...pendentes],
        periodo: {
          ...p,
          entregas: p.entregas.map((x) => (x.id === pedidoId ? { ...x, etapa: 'concluido', falta: 0, hora: 'entregue 20h41' } : x)),
          quantidadeEntregas: p.quantidadeEntregas + 1,
          remuneracao: { ...r, entregas: r.entregas + ent.remuneracao, devida: r.devida + ent.remuneracao, aPagar: r.aPagar + ent.remuneracao },
        },
      };
    });
  },
  async receberRepasse(entregadorId, r) {
    const e = store.get().entregadores.find((x) => x.id === entregadorId);
    if (!e || r.valor > e.pendenteTotal) throw new Error('Valor maior que o que ele deve');
    let resta = r.valor;
    mudar(entregadorId, (x) => ({
      ...x,
      pendencias: x.pendencias
        .map((p) => {
          const v = Math.min(resta, p.pendente);
          resta -= v;
          return { ...p, pendente: p.pendente - v };
        })
        .filter((p) => p.pendente > 0),
    }));
    if (r.meio === 'dinheiro') await mockCaixa.registrar({ hora: '20h41', kind: 'devolucao', desc: `${nome(entregadorId)}, devolução`, valor: r.valor / 100 });
  },
  async iniciarPeriodo(entregadorId) {
    mudar(entregadorId, (e) => ({
      ...e,
      periodo: { id: `p-${e.id}-${Date.now()}`, desde: 'Agora', pendenciasAnteriores: e.pendenteTotal, cienciaPor: e.pendenteTotal ? 'Valdeci' : null, entregas: [], quantidadeEntregas: 0, remuneracao: { entregas: 0, ajustes: [], devida: 0, paga: 0, aPagar: 0 }, pendente: 0, encerradoEm: null, justificativa: null, repasses: [], fundo: [] },
      pendencias: e.pendencias.map((p) => ({ ...p, anterior: true })),
    }));
  },
  async encerrarPeriodo(periodoId, justificativa) {
    const e = doPeriodo(periodoId);
    if (!e?.periodo) throw new Error('Período não encontrado');
    if (e.naRua.length) throw new Error('Ainda há entrega na rua');
    if ((e.periodo.pendente > 0 || e.fundo > 0) && !justificativa) throw new Error('Explique a pendência antes de encerrar');
    const fechado = { ...e.periodo, encerradoEm: 'Hoje', justificativa };
    ANTERIORES[e.id] = [fechado, ...(ANTERIORES[e.id] ?? [])];
    mudar(e.id, (x) => ({ ...x, periodo: null, pendencias: x.pendencias.map((p) => ({ ...p, anterior: true })) }));
  },
  async pagarRemuneracao(periodoId, p) {
    const e = doPeriodo(periodoId);
    if (!e?.periodo || p.valor > e.periodo.remuneracao.aPagar) throw new Error('Valor maior que a remuneração a pagar');
    mudar(e.id, (x) => {
      if (!x.periodo) return x;
      const r = x.periodo.remuneracao;
      return { ...x, periodo: { ...x.periodo, remuneracao: { ...r, paga: r.paga + p.valor, aPagar: r.aPagar - p.valor } } };
    });
    if (p.meio === 'dinheiro') await mockCaixa.registrar({ hora: '20h41', kind: 'despesa', desc: `Remuneração de ${e.nome}`, valor: -p.valor / 100 });
  },
  async ajustarRemuneracao(periodoId, a) {
    const e = doPeriodo(periodoId);
    if (!e?.periodo) throw new Error('Período não encontrado');
    mudar(e.id, (x) => {
      if (!x.periodo) return x;
      const r = x.periodo.remuneracao;
      return { ...x, periodo: { ...x.periodo, remuneracao: { ...r, ajustes: [...r.ajustes, a], devida: r.devida + a.valor, aPagar: Math.max(0, r.aPagar + a.valor) } } };
    });
  },
  async entregarFundo(entregadorId, f) {
    const e = store.get().entregadores.find((x) => x.id === entregadorId);
    if (!e) throw new Error('Entregador não encontrado');
    mudar(entregadorId, (x) => ({ ...x, fundo: x.fundo + f.valor, periodo: x.periodo && { ...x.periodo, fundo: [...x.periodo.fundo, { tipo: 'entrega', valor: f.valor, quando: 'Agora', autor: 'Você' }] } }));
    await mockCaixa.registrar({ hora: '18h00', kind: 'fundo', desc: `Fundo de troco de ${e.nome}`, valor: -f.valor / 100 });
  },
  async devolverFundo(entregadorId, f) {
    const e = store.get().entregadores.find((x) => x.id === entregadorId);
    if (!e || f.valor > e.fundo) throw new Error('Valor maior que o fundo com ele');
    mudar(entregadorId, (x) => ({ ...x, fundo: x.fundo - f.valor, periodo: x.periodo && { ...x.periodo, fundo: [...x.periodo.fundo, { tipo: 'devolucao', valor: f.valor, quando: 'Agora', autor: 'Você' }] } }));
    await mockCaixa.registrar({ hora: '22h00', kind: 'fundoVolta', desc: `Fundo de troco devolvido por ${e.nome}`, valor: f.valor / 100 });
  },
  async alterarEndereco(pedidoId, e) {
    const troca = (x: EntregaResumo) => (x.id === pedidoId ? { ...x, endereco: e.endereco } : x);
    store.set((s) => ({ ...s, prontos: s.prontos.map(troca), entregadores: s.entregadores.map((d) => normalizar({ ...d, periodo: d.periodo && { ...d.periodo, entregas: d.periodo.entregas.map(troca) } })) }));
  },
  async periodos(entregadorId) {
    return ANTERIORES[entregadorId] ?? [];
  },
};
