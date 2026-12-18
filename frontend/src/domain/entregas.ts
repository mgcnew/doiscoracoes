/**
 * Entregas e acerto do entregador (FIN-043 a FIN-057). Valores em centavos (invariante 13).
 * O entregador deve ao restaurante cada pagamento que ficou com ele (pendência por pedido) e
 * recebe a remuneração à parte: uma coisa nunca é descontada da outra (FIN-043, FIN-048).
 */

export interface EntregaResumo {
  id: string;
  numero: number;
  etapa: 'pronto' | 'entrega' | 'concluido' | 'cancelado' | 'recusado' | 'aguardando' | 'preparo';
  cliente: string;
  telefone: string | null;
  endereco: string;
  total: number;
  /** Quanto ainda falta receber do cliente. */
  falta: number;
  taxaEntrega: number;
  /** C-Q04: taxa calculada pela rota; é o que o entregador recebe pela entrega. */
  remuneracao: number;
  /** "saiu 20h22", "entregue 20h41". */
  hora: string;
  /** ENT-003: pronto de novo depois de uma tentativa (voltou sem entregar). */
  saiuAntes?: boolean;
  /** PED-004: como o cliente combinou pagar (ex.: "Dinheiro na entrega, troco para 100,00"). */
  pagamentoCombinado?: string;
}

export interface Pendencia {
  pagamentoId: string;
  pedido: number;
  meio: 'dinheiro' | 'pix';
  valor: number;
  pendente: number;
  /** Nasceu num período já encerrado (FIN-057). */
  anterior: boolean;
}

export interface Remuneracao {
  entregas: number;
  ajustes: Array<{ diaria?: boolean; valor: number; motivo: string }>;
  devida: number;
  paga: number;
  aPagar: number;
}

export interface Periodo {
  id: string;
  /** "Ter 02/12, 18h05". */
  desde: string;
  pendenciasAnteriores: number;
  cienciaPor: string | null;
  entregas: EntregaResumo[];
  /** Entregas concluídas no período. */
  quantidadeEntregas: number;
  remuneracao: Remuneracao;
  /** Pendências deste período ainda não repassadas. */
  pendente: number;
  encerradoEm: string | null;
  justificativa: string | null;
  /** FIN-046: o que ele repassou das entregas deste período ("Ter 02/12, 22h10"). */
  repasses: Array<{ valor: number; meio: 'dinheiro' | 'maquininha' | 'conta'; quando: string; autor: string }>;
  /** FIN-049: fundo de troco entregue e devolvido neste período. */
  fundo: Array<{ tipo: 'entrega' | 'devolucao'; valor: number; quando: string; autor: string }>;
}

export interface Entregador {
  disponivelParaDespacho?: boolean;
  id: string;
  nome: string;
  /** FOT-001: foto do entregador, quando tem. */
  foto?: string | null;
  periodo: Periodo | null;
  naRua: EntregaResumo[];
  pendencias: Pendencia[];
  pendenteAnterior: number;
  pendenteTotal: number;
  /** FIN-049: fundo de troco que está com ele. */
  fundo: number;
}

export const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
    .padEnd(2, nome[1]?.toUpperCase() ?? '');


export type Situacao = 'sem_periodo' | 'na_rua' | 'deve' | 'a_pagar' | 'em_dia';

/** Situação do entregador para o acerto: o que falta ele devolver e o que falta pagar a ele. */
export function situacao(e: Entregador): Situacao {
  if (e.naRua.length > 0) return 'na_rua';
  if (e.pendenteTotal > 0) return 'deve';
  if (e.periodo && e.periodo.remuneracao.aPagar > 0) return 'a_pagar';
  return e.periodo ? 'em_dia' : 'sem_periodo';
}

export const SITUACAO_LABEL: Record<Situacao, { label: string; cls: string }> = {
  sem_periodo: { label: 'Sem período aberto', cls: 'bg-chip text-body' },
  na_rua: { label: 'Com entrega na rua', cls: 'bg-warn-bg text-warn-ink' },
  deve: { label: 'Tem valor a devolver', cls: 'bg-warn-bg text-warn-ink' },
  a_pagar: { label: 'Remuneração a pagar', cls: 'bg-info-bg text-info-ink' },
  em_dia: { label: 'Em dia', cls: 'bg-ok-bg text-ok-ink' },
};
