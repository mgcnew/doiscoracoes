import type { EntregasService, EntregasState, MinhasEntregas } from '../contracts/entregas';
import type { EntregaResumo, Entregador, Periodo } from '@/domain/entregas';
import { api } from './client';
import { httpPedidos } from './pedidos';
import { createStore } from '../mock/store';

/** Como o backend devolve (`backend/src/entregas`). Valores em centavos. */
interface EntregaApi {
  id: string;
  numero: number;
  etapa: EntregaResumo['etapa'];
  pagamentoCombinado?: string | null;
  cliente: string | null;
  telefone: string | null;
  endereco: string | null;
  total: number;
  pago: number;
  taxaEntrega: number;
  remuneracao: number;
  saiuEm: string | null;
  encerradoEm: string | null;
}
interface PeriodoApi {
  id: string;
  iniciadoEm: string;
  pendenciasAnteriores: number;
  cienciaPor: string | null;
  encerradoEm: string | null;
  justificativa: string | null;
  entregas: EntregaApi[];
  remuneracao: Periodo['remuneracao'];
  pendente: number;
  repasses: Array<{ valor: number; meio: 'dinheiro' | 'maquininha' | 'conta'; em: string; autor: string }>;
  fundo: Array<{ tipo: 'entrega' | 'devolucao'; valor: number; em: string; autor: string }>;
}
interface EntregadorApi {
  disponivelParaDespacho: boolean;
  id: string;
  nome: string;
  foto?: string | null;
  periodo: PeriodoApi | null;
  naRua: EntregaApi[];
  pendencias: Array<{ pagamentoId: string; pedido: number; periodoId: string | null; meio: 'dinheiro' | 'pix'; valor: number; pendente: number }>;
  pendenteAnterior: number;
  pendenteTotal: number;
  fundo: number;
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', ...o });
const hora = (iso: string) => fmt({ hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', 'h');
const dia = (iso: string) => {
  const d = new Date(iso);
  const s = fmt({ weekday: 'short' }).format(d).replace('.', '');
  return `${s.charAt(0).toUpperCase()}${s.slice(1)} ${fmt({ day: '2-digit', month: '2-digit' }).format(d)}`;
};

const entrega = (e: EntregaApi): EntregaResumo => ({
  id: e.id,
  numero: e.numero,
  etapa: e.etapa,
  cliente: e.cliente ?? '',
  telefone: e.telefone,
  endereco: e.endereco ?? '',
  total: e.total,
  falta: Math.max(0, e.total - e.pago),
  taxaEntrega: e.taxaEntrega,
  remuneracao: e.remuneracao,
  hora: e.encerradoEm && e.etapa === 'concluido' ? `entregue ${hora(e.encerradoEm)}` : e.saiuEm ? `saiu ${hora(e.saiuEm)}` : '',
  saiuAntes: e.etapa === 'pronto' && !!e.saiuEm,
  ...(e.pagamentoCombinado && { pagamentoCombinado: e.pagamentoCombinado }),
});

const periodo = (p: PeriodoApi): Periodo => ({
  id: p.id,
  desde: `${dia(p.iniciadoEm)}, ${hora(p.iniciadoEm)}`,
  pendenciasAnteriores: p.pendenciasAnteriores,
  cienciaPor: p.cienciaPor,
  entregas: p.entregas.map(entrega),
  quantidadeEntregas: p.entregas.filter((e) => e.etapa === 'concluido').length,
  remuneracao: p.remuneracao,
  pendente: p.pendente,
  encerradoEm: p.encerradoEm ? dia(p.encerradoEm) : null,
  justificativa: p.justificativa,
  repasses: p.repasses.map((r) => ({ valor: r.valor, meio: r.meio, quando: `${dia(r.em)}, ${hora(r.em)}`, autor: r.autor })),
  fundo: p.fundo.map((f) => ({ tipo: f.tipo, valor: f.valor, quando: `${dia(f.em)}, ${hora(f.em)}`, autor: f.autor })),
});

const entregador = (e: EntregadorApi): Entregador => ({
  disponivelParaDespacho: e.disponivelParaDespacho,
  id: e.id,
  nome: e.nome,
  foto: e.foto ?? null,
  periodo: e.periodo ? periodo(e.periodo) : null,
  naRua: e.naRua.map(entrega),
  pendencias: e.pendencias.map((p) => ({ pagamentoId: p.pagamentoId, pedido: p.pedido, meio: p.meio, valor: p.valor, pendente: p.pendente, anterior: p.periodoId !== e.periodo?.id })),
  pendenteAnterior: e.pendenteAnterior,
  pendenteTotal: e.pendenteTotal,
  fundo: e.fundo,
});

const store = createStore<EntregasState>({ prontos: [], entregadores: [], carregado: false }, { carregado: false });
let assinantes = 0;
let soltar: (() => void) | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

async function recarregar(): Promise<void> {
  try {
    const s = await api<{ prontos: EntregaApi[]; entregadores: EntregadorApi[] }>('GET', '/entregas');
    store.set(() => ({ prontos: s.prontos.map(entrega), entregadores: s.entregadores.map(entregador), carregado: true }));
  } catch {
    // Sem conexão ou sem permissão: mantém o que já está na tela.
    store.marcarCarregado();
  }
}

export const httpEntregas: EntregasService = {
  carregado: () => store.carregado(),
  snapshot: () => store.get(),
  subscribe(listener) {
    const off = store.subscribe(listener);
    if (assinantes++ === 0) {
      void recarregar();
      // Os avisos ao vivo dos pedidos (D-08) também avisam de entregas e repasses.
      soltar = httpPedidos.subscribe(() => void recarregar());
      timer = setInterval(() => void recarregar(), 30_000);
    }
    return () => {
      off();
      if (--assinantes === 0) {
        soltar?.();
        if (timer) clearInterval(timer);
        soltar = null;
        timer = null;
      }
    };
  },
  async minhas() {
    const m = await api<EntregadorApi & { anteriores: PeriodoApi[] }>('GET', '/entregas/minhas');
    return { ...entregador(m), anteriores: m.anteriores.map(periodo) } satisfies MinhasEntregas;
  },
  async enviar(pedidoId, entregadorId, novaTaxa, cupomAqui) {
    await api('POST', `/pedidos/${pedidoId}/etapa`, { para: 'entrega', entregadorId, novaTaxa: novaTaxa || null, ...(cupomAqui && { cupomAqui: true }) });
    await recarregar();
  },
  async voltou(pedidoId, d) {
    await api('POST', `/entregas/pedidos/${pedidoId}/voltou`, d);
    await recarregar();
  },
  async trocarEntregador(pedidoId, d) {
    await api('POST', `/entregas/pedidos/${pedidoId}/entregador`, d);
    await recarregar();
  },
  async concluir(pedidoId, pagamento) {
    await api('POST', `/entregas/pedidos/${pedidoId}/concluir`, { pagamento });
    await recarregar();
  },
  async receberRepasse(entregadorId, r) {
    await api('POST', `/entregadores/${entregadorId}/repasses`, { ...r, referencia: r.referencia || null });
    await recarregar();
  },
  async iniciarPeriodo(entregadorId, ciente) {
    await api('POST', `/entregadores/${entregadorId}/periodo`, { ciente });
    await recarregar();
  },
  async encerrarPeriodo(periodoId, justificativa) {
    await api('POST', `/periodos/${periodoId}/encerrar`, { justificativa });
    await recarregar();
  },
  async pagarRemuneracao(periodoId, p) {
    await api('POST', `/periodos/${periodoId}/remuneracao`, p);
    await recarregar();
  },
  async ajustarRemuneracao(periodoId, a) {
    await api('POST', `/periodos/${periodoId}/ajustes`, a);
    await recarregar();
  },
  async entregarFundo(entregadorId, f) {
    await api('POST', `/entregadores/${entregadorId}/fundo`, f);
    await recarregar();
  },
  async devolverFundo(entregadorId, f) {
    await api('POST', `/entregadores/${entregadorId}/fundo/devolucao`, f);
    await recarregar();
  },
  async alterarEndereco(pedidoId, e) {
    await api('PUT', `/pedidos/${pedidoId}/endereco`, { endereco: e.endereco, cidade: e.cidade || null, taxaEntregaCentavos: e.taxa ?? null, taxaEntregaMotivo: e.motivo || null });
    await recarregar();
  },
  async periodos(entregadorId) {
    return (await api<{ periodos: PeriodoApi[] }>('GET', `/entregadores/${entregadorId}/periodos`)).periodos.map(periodo);
  },
};
