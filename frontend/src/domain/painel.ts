/** Tipos e regras puras do painel dos proprietários. */
import type { Tone } from '@/components/ui';
import type { IconName } from '@/components/ui';

export type PeriodKey = 'hoje' | 'ontem' | 'semana' | 'mes';

export const PERIOD_LABEL: Record<PeriodKey, string> = { hoje: 'Hoje', ontem: 'Ontem', semana: 'Esta semana', mes: 'Este mês' };

export type BarKind = 'value' | 'now' | 'closed' | 'future';

export interface SalesBar {
  label: string;
  /** Rótulo curto para o celular (ex.: "Seg" em vez de "Seg 16"). */
  labelShort: string;
  value: number | null;
  kind: BarKind;
}

export interface Shift {
  nome: string;
  sub: string;
  valor: number;
  pedidos: number;
  status?: string;
  live?: boolean;
}

export interface SalesPeriod {
  /** 'outro': "Outras datas", escolhidas pela pessoa. */
  key: PeriodKey | 'outro';
  label: string;
  subtitle: string;
  short: string;
  faturamento: number;
  pedidos: number;
  comparacao: string;
  comparacaoTexto: string;
  turnos: Shift[];
  recebimentos: Array<{ forma: string; valor: number }>;
  emAberto: number;
  canais: { mesa: number; balcao: number; delivery: number };
  despesas: number;
  chartTitle: string;
  chartNote: string;
  /** Mostra as faixas "Almoço" e "Noite" sob o gráfico por hora. */
  bands: boolean;
  unit: 'hora' | 'dia' | 'semana';
  bars: SalesBar[];
}

export interface PipelineStage {
  label: string;
  labelShort: string;
  count: number;
  tone: Tone;
}

export interface LiveOrder {
  id: string;
  numero: string;
  tipo: string;
  quem: string;
  itens: string;
  valor: number;
  situacao: string;
  tempo: string;
  tempoCurto: string;
  tone: Tone;
}

export interface Alert {
  /** AVI-002: o tipo do aviso (contas, estoque, caixa...) e o que há nele, para limpar e adiar. */
  tipo?: string;
  itens?: string[];
  title: string;
  text: string;
  textShort: string;
  action: string;
  to: string;
  icon: IconName;
  tone: Tone;
}

export interface BillRow {
  fornecedor: string;
  descricao: string;
  valor: number;
  boleto: boolean;
  /** Para copiar e colar no aplicativo do banco. */
  linhaDigitavel?: string;
}

export interface BillGroup {
  title: string;
  titleShort: string;
  late: boolean;
  rows: BillRow[];
}

export interface Projection {
  titulo: string;
  contasAPagar: number;
  saldoInformado: number;
  saldoInformadoPor: string;
  saldoInformadoEm: string;
  /** REL-006, com a API: soma dos saldos calculados de todas as contas (FIN-014). */
  saldoCalculado?: number;
}

export interface NowStatus {
  pizzariaAberta: { titulo: string; detalhe: string; detalheCurto: string };
  caixa: { titulo: string; tituloCurto: string; detalhe: string; detalheCurto: string };
  pedidos: { titulo: string; detalhe: string };
  entregas: { titulo: string; detalhe: string };
  taxasAcertar: { total: number; detalhe: string };
  atualizadoAs: string;
}

export interface PainelData {
  saudacao: string;
  dataHora: string;
  agora: NowStatus;
  /** Só o período aberto vem com o painel; os outros chegam quando a pessoa clica. */
  periods: Partial<Record<PeriodKey, SalesPeriod>>;
  pipeline: PipelineStage[];
  orders: LiveOrder[];
  alerts: Alert[];
  /** AVI-002: o que esta pessoa limpou ou adiou no sino. */
  ocultos?: AvisoOculto[];
  bills: { ate: string; ateCurto: string; groups: BillGroup[] };
  projecao: Projection;
  /** REL-004: falso quando a pessoa não tem "Ver financeiro e relatórios". */
  financeiroVisivel?: boolean;
}

/** Parte do total em % inteiro; 0 quando ainda não há faturamento. */
export const participacao = (valor: number, total: number) => (total > 0 ? Math.round((valor / total) * 100) : 0);

export const ticketMedio = (p: Pick<SalesPeriod, 'faturamento' | 'pedidos'>) => (p.pedidos > 0 ? p.faturamento / p.pedidos : 0);

/** Resultado gerencial = faturamento − despesas registradas (não é lucro contábil). */
export const resultadoGerencial = (p: Pick<SalesPeriod, 'faturamento' | 'despesas'>) => p.faturamento - p.despesas;

/** Percentual inteiro de cada forma de pagamento sobre o total recebido. */
/**
 * GRF-001: cada forma de pagamento com a sua cor, sempre a mesma (no Início e nos Relatórios).
 * Paleta validada para daltonismo e contraste (todos os pares); o nome e o valor vão escritos ao
 * lado, porque as cores claras ficam abaixo de 3:1 no fundo branco.
 */
export function corDoMeio(nome: string): string {
  const n = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (n.includes('pix')) return '#1baf7a';
  if (n.includes('dinheiro')) return '#008300';
  if (n.includes('credito')) return '#2a78d6';
  if (n.includes('debito')) return '#e87ba4';
  if (n.includes('vale')) return '#eda100';
  return '#8f8b84';
}

export function recebimentosComPercentual(receb: SalesPeriod['recebimentos']) {
  const total = receb.reduce((s, r) => s + r.valor, 0);
  return {
    total,
    rows: receb.map((r) => ({ ...r, pct: total > 0 ? Math.round((r.valor / total) * 100) : 0 })),
  };
}

/** Quanto falta para cobrir as contas com o saldo (o calculado, quando há; senão o informado). */
export const faltaCobrir = (p: Projection) => Math.max(0, p.contasAPagar - (p.saldoCalculado ?? p.saldoInformado));

/** Total "a pagar até" a data do bloco, com as vencidas (FIN-017, REL-006). */
export const totalContas = (groups: BillGroup[]) => groups.reduce((s, g) => s + g.rows.reduce((t, r) => t + r.valor, 0), 0);
export const totalGrupo = (g: BillGroup) => g.rows.reduce((t, r) => t + r.valor, 0);

/** Altura da barra proporcional ao maior valor do período (mínimo 4 px). */
export function barHeight(value: number, max: number, full: number): number {
  if (max <= 0) return 4;
  return Math.max(4, Math.round((value / max) * full));
}

export function melhorBarra(bars: SalesBar[]): SalesBar | undefined {
  return bars
    .filter((b) => typeof b.value === 'number')
    .reduce<SalesBar | undefined>((a, b) => (a === undefined || (b.value ?? 0) > (a.value ?? 0) ? b : a), undefined);
}

/** AVI-002: aviso do sino limpo (ate nulo) ou adiado até `ate`. */
export interface AvisoOculto {
  tipo: string;
  itens: string[];
  ate: string | null;
}

/** Escondido no sino: limpo ou adiado, e sem item novo desde então. */
export function avisoEscondido(a: Alert, ocultos: AvisoOculto[] = [], agora = Date.now()): boolean {
  const o = a.tipo ? ocultos.find((x) => x.tipo === a.tipo) : undefined;
  if (!o || (o.ate && Date.parse(o.ate) <= agora)) return false;
  return (a.itens ?? []).every((i) => o.itens.includes(i));
}

