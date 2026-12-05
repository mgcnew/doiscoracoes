import type { CaixaService, CaixaState } from '../contracts/caixa';
import type { CashKind, CashMove, Fechamento } from '@/domain/caixa';
import { api } from './client';
import { createStore } from '../mock/store';

/** Turno como o backend devolve (`backend/src/caixa`). Valores em centavos. */
interface TurnoApi {
  id: string;
  periodo: 'dia' | 'noite';
  abertoPor: { id: string; nome: string };
  abertoEm: string;
  fundoContado: number;
  esperado: number | null;
  asCegas?: boolean;
  contagens?: number;
  primeiraContagem?: number | null;
  ultimaContagem?: number | null;
  fechadoEm: string | null;
  fechadoPor: string | null;
  encontrado: number | null;
  diferenca: number | null;
  motivoDiferenca: 'sei' | 'nao' | null;
  justificativaFechamento: string | null;
  movimentos: Array<{
    id: string;
    tipo:
      | 'suprimento'
      | 'sangria'
      | 'despesa'
      | 'venda'
      | 'devolucao_entregador'
      | 'reversao'
      | 'devolucao_cliente'
      | 'remuneracao_entregador'
      | 'recebimento_fiado'
      | 'repasse_funcionario'
      | 'adiantamento'
      | 'retirada_pessoal'
      | 'fundo_entregador'
      | 'devolucao_fundo';
    valor: number;
    descricao: string;
    categoria: string | null;
    destino: string | null;
    autor: string;
    ocorridoEm: string;
    lancadoDepois: boolean;
    revertido: boolean;
  }>;
}

interface SituacaoApi {
  aberto: TurnoApi | null;
  ultimoFechado: TurnoApi | null;
  deixadoNaGaveta: number | null;
  categoriasDespesa: string[];
  /** Pix, cartão, vale e o que ficou com os entregadores no turno: não entra na gaveta. */
  foraDaGaveta: Array<{ nome: string; valor: number }>;
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', ...o });
const hora = (iso: string) => fmt({ hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', 'h');
/** "14h47" se for hoje; "02/12, 14h47" se o turno começou noutro dia (caixa esquecido aberto). */
const horaOuDia = (iso: string) => {
  const d = (x: Date) => fmt({ day: '2-digit', month: '2-digit' }).format(x);
  return d(new Date(iso)) === d(new Date()) ? hora(iso) : `${d(new Date(iso))}, ${hora(iso)}`;
};
const dia = (iso: string) => {
  const d = new Date(iso);
  const semana = fmt({ weekday: 'short' }).format(d).replace('.', '');
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)} ${fmt({ day: '2-digit', month: '2-digit' }).format(d)}`;
};
const TURNO = { dia: 'dia', noite: 'noite' } as const;

const KIND: Record<TurnoApi['movimentos'][number]['tipo'], CashKind> = {
  suprimento: 'troco',
  sangria: 'sangria',
  despesa: 'despesa',
  venda: 'venda',
  devolucao_entregador: 'devolucao',
  reversao: 'reversao',
  devolucao_cliente: 'estorno',
  remuneracao_entregador: 'remuneracao',
  recebimento_fiado: 'fiado',
  repasse_funcionario: 'repasse',
  adiantamento: 'repasse',
  retirada_pessoal: 'retirada',
  fundo_entregador: 'fundo',
  devolucao_fundo: 'fundoVolta',
};
const TIPO: Partial<Record<CashKind, 'suprimento' | 'sangria' | 'despesa'>> = { troco: 'suprimento', sangria: 'sangria', despesa: 'despesa' };

function movimentos(t: TurnoApi): CashMove[] {
  return [
    { hora: hora(t.abertoEm), kind: 'abertura', desc: `Contado por ${t.abertoPor.nome}`, valor: t.fundoContado / 100 },
    ...t.movimentos.map((m) => ({
      hora: hora(m.ocorridoEm),
      kind: KIND[m.tipo],
      desc: [m.descricao, m.destino, m.categoria?.toLowerCase(), m.lancadoDepois ? 'lançado depois' : null].filter(Boolean).join(', '),
      valor: m.valor / 100,
      id: m.id,
      ...(m.categoria && { categoria: m.categoria }),
      revertido: m.revertido,
      lancadoDepois: m.lancadoDepois,
    })),
  ];
}

const paraFechamento = (t: TurnoApi): Fechamento => ({
  quando: `${t.fechadoEm ? dia(t.fechadoEm) : ''}, ${TURNO[t.periodo]}`,
  quem: `${t.abertoPor.nome}${t.diferenca ? (t.motivoDiferenca === 'sei' ? ', justificou' : ', não sabia o motivo') : ''}`,
  dif: (t.diferenca ?? 0) / 100,
});

const vazio: CaixaState = {
  step: 'abrir',
  moves: [],
  info: {
    turno: { operador: '', turno: '', abertoAs: '', fechaAs: '', anterior: null, contadoPadrao: '' },
    outrasFormas: [],
    historico: [],
    categoriasDespesa: [],
    sugestoes: { troco: { motivo: '', valor: '' }, sangria: { motivo: '', valor: '' }, despesa: { motivo: '', valor: '' } },
  },
};

const store = createStore<CaixaState>(vazio, { carregado: false });
// Etapas que são só da tela: conferindo antes de fechar, ou o resumo logo depois de fechar.
let local: 'fechar' | 'fechado' | null = null;
let aberto: TurnoApi | null = null;
let assinantes = 0;

async function recarregar(): Promise<void> {
  const [s, { fechamentos }] = await Promise.all([api<SituacaoApi>('GET', '/caixa'), api<{ fechamentos: TurnoApi[] }>('GET', '/caixa/fechamentos')]);
  aberto = s.aberto;
  const t = s.aberto ?? (local === 'fechado' ? s.ultimoFechado : null);
  const ant = s.ultimoFechado;
  const anterior = ant?.fechadoEm ? { quem: ant.fechadoPor ?? ant.abertoPor.nome, turno: TURNO[ant.periodo], fechouAs: hora(ant.fechadoEm), deixou: s.deixadoNaGaveta === null ? null : s.deixadoNaGaveta / 100 } : null;
  const step = s.aberto ? (local === 'fechar' ? 'fechar' : 'turno') : local === 'fechado' && t ? 'fechado' : 'abrir';
  store.set((prev) => ({
    step,
    moves: t ? movimentos(t) : [],
    conferencia: {
      asCegas: !!t?.asCegas,
      esperado: t?.esperado == null ? null : t.esperado / 100,
      contagens: t?.contagens ?? 0,
      primeira: t?.primeiraContagem == null ? null : t.primeiraContagem / 100,
      ultima: t?.ultimaContagem == null ? null : t.ultimaContagem / 100,
    },
    ...(step === 'fechado' && t && prev.fechamento && { fechamento: prev.fechamento }),
    info: {
      ...prev.info,
      turno: {
        operador: t?.abertoPor.nome ?? '',
        turno: t ? TURNO[t.periodo] : '',
        abertoAs: t ? horaOuDia(t.abertoEm) : '',
        fechaAs: t?.fechadoEm ? hora(t.fechadoEm) : '',
        anterior,
        contadoPadrao: '',
      },
      historico: fechamentos.map(paraFechamento),
      categoriasDespesa: s.categoriasDespesa,
      outrasFormas: s.foraDaGaveta.map((f) => ({ nome: f.nome, valor: f.valor / 100 })),
    },
  }));
}

const turnoDoDia = () => (Number(fmt({ hour: '2-digit', hourCycle: 'h23' }).format(new Date())) < 16 ? 'dia' : 'noite');

export const httpCaixa: CaixaService = {
  carregado: () => store.carregado(),
  snapshot: () => store.get(),
  subscribe(listener) {
    const off = store.subscribe(listener);
    if (assinantes++ === 0) void recarregar().catch(() => store.marcarCarregado());
    return () => {
      off();
      assinantes--;
    };
  },
  async abrir(fundoContado, justificativa) {
    await api('POST', '/caixa/abrir', { periodo: turnoDoDia(), fundoContado: Math.round(fundoContado * 100), justificativa: justificativa || null });
    local = null;
    await recarregar();
  },
  async registrar(move) {
    const tipo = TIPO[move.kind];
    if (!tipo) throw new Error('Este movimento entra pelo pagamento ou pelo acerto do entregador.');
    const valor = Math.round(Math.abs(move.valor) * 100);
    const corpo = tipo === 'despesa' ? { tipo, valor, descricao: move.desc, categoria: move.categoria ?? 'Outros' } : tipo === 'sangria' ? { tipo, valor, descricao: 'Sangria', destino: move.desc } : { tipo, valor, descricao: move.desc };
    const r = await api<{ aviso: string | null }>('POST', '/caixa/movimentos', corpo);
    await recarregar();
    return r.aviso;
  },
  async desfazerUltimo() {
    const ultimo = aberto?.movimentos.findLast((m) => ['suprimento', 'sangria', 'despesa'].includes(m.tipo) && !m.revertido);
    if (!ultimo) return;
    await api('POST', `/caixa/movimentos/${ultimo.id}/reverter`, { motivo: 'Desfeito logo após o lançamento' });
    await recarregar();
  },
  irParaConferencia() {
    local = 'fechar';
    store.set((s) => ({ ...s, step: 'fechar' }));
  },
  voltarAoTurno() {
    local = null;
    store.set((s) => ({ ...s, step: 'turno' }));
  },
  async fechar(f) {
    await api('POST', '/caixa/fechar', {
      encontrado: Math.round(f.encontrado * 100),
      motivo: f.motivo,
      justificativa: f.justificativa || null,
      sangria: f.sangria ? { valor: Math.round(f.sangria.valor * 100), destino: f.sangria.destino } : null,
    });
    local = 'fechado';
    const registro = f.motivo === null ? 'Conferiu' : f.motivo === 'sei' ? `Justificada: ${f.justificativa}` : 'Motivo desconhecido, ciência confirmada';
    store.set((s) => ({ ...s, fechamento: { encontrado: f.encontrado, registro, sangria: f.sangria?.valor ?? 0 } }));
    await recarregar();
  },
  novoTurno() {
    local = null;
    void recarregar();
  },
  async conferir(encontrado) {
    await api('POST', '/caixa/conferir', { encontrado: Math.round(encontrado * 100) });
    await recarregar();
  },
  async devolucoesPendentes() {
    const { devolucoes } = await api<{ devolucoes: Array<{ id: string; valor: number; meio: string; motivo: string; conta: string; numero: number | null; pedidaEm: string; pedidaPor: string }> }>('GET', '/caixa/devolucoes');
    return devolucoes.map((d) => ({ id: d.id, valor: d.valor / 100, meio: d.meio, motivo: d.motivo, conta: d.conta, numero: d.numero, quando: horaOuDia(d.pedidaEm), pedidaPor: d.pedidaPor }));
  },
};
