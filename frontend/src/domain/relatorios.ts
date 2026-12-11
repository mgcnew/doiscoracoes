export type ReportKey = 'semana' | 'mes';

/** REL-007: o período dos relatórios; `chave` diz qual atalho está marcado ("outro": datas escolhidas). */
export type ChavePeriodoRel = 'hoje' | 'ontem' | 'semana' | 'mes' | 'mesPassado' | 'outro';
export interface PeriodoRel {
  chave: ChavePeriodoRel;
  /** AAAA-MM-DD, os dois inclusivos. */
  de: string;
  ate: string;
  rotulo: string;
}
export const ATALHOS_PERIODO: Array<{ chave: Exclude<ChavePeriodoRel, 'outro'>; rotulo: string }> = [
  { chave: 'hoje', rotulo: 'Hoje' },
  { chave: 'ontem', rotulo: 'Ontem' },
  { chave: 'semana', rotulo: 'Esta semana' },
  { chave: 'mes', rotulo: 'Este mês' },
  { chave: 'mesPassado', rotulo: 'Mês passado' },
];
/** Hoje em São Paulo, AAAA-MM-DD. */
export const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const somar = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const ddmmRel = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** O período de um atalho, a partir de hoje (AAAA-MM-DD em São Paulo). */
export function periodoDoAtalho(chave: Exclude<ChavePeriodoRel, 'outro'>, hoje: string): PeriodoRel {
  const rotulo = ATALHOS_PERIODO.find((a) => a.chave === chave)?.rotulo ?? '';
  if (chave === 'hoje') return { chave, de: hoje, ate: hoje, rotulo };
  if (chave === 'ontem') return { chave, de: somar(hoje, -1), ate: somar(hoje, -1), rotulo };
  if (chave === 'semana') return { chave, de: somar(hoje, -((new Date(`${hoje}T12:00:00Z`).getUTCDay() + 6) % 7)), ate: hoje, rotulo };
  if (chave === 'mes') return { chave, de: `${hoje.slice(0, 7)}-01`, ate: hoje, rotulo };
  const fimPassado = somar(`${hoje.slice(0, 7)}-01`, -1);
  return { chave, de: `${fimPassado.slice(0, 7)}-01`, ate: fimPassado, rotulo };
}

/** Datas escolhidas: "02/12 a 08/12" (ou um dia só). */
export const periodoEscolhido = (de: string, ate: string): PeriodoRel => ({ chave: 'outro', de, ate, rotulo: de === ate ? ddmmRel(de) : `${ddmmRel(de)} a ${ddmmRel(ate)}` });

/** REL-007: cada venda do período (a mesa, uma conta só). Valores em reais. */
export interface VendaDetalhada {
  id: string;
  numeros: number[];
  canal: 'salao' | 'balcao' | 'retirada' | 'delivery';
  mesa: number | null;
  /** ISO: quando entrou no faturamento. */
  em: string;
  turno: 'almoco' | 'noite' | 'fora';
  cliente: string | null;
  atendente: string | null;
  itens: Array<{ descricao: string; quantidade: number; total: number }>;
  desconto: number;
  entrega: number;
  valor: number;
  pagamentos: Array<{ meio: string; valor: number }>;
}
export interface CanceladoDoPeriodo {
  id: string;
  numero: number;
  canal: VendaDetalhada['canal'];
  mesa: number | null;
  etapa: 'cancelado' | 'recusado';
  cliente: string | null;
  em: string;
  motivo: string | null;
  valor: number;
}
export interface VendasDetalhadas {
  vendas: VendaDetalhada[];
  cancelados: CanceladoDoPeriodo[];
  produtos: Array<{ produto: string; categoria: string; quantidade: number; total: number }>;
}

export const NOME_DO_CANAL: Record<VendaDetalhada['canal'], string> = { salao: 'Mesa', balcao: 'Balcão', retirada: 'Retirada', delivery: 'Delivery' };
/** "Mesa 4", "Balcão", "Delivery". */
export const ondeFoi = (v: { canal: VendaDetalhada['canal']; mesa: number | null }) => (v.canal === 'salao' && v.mesa ? `Mesa ${v.mesa}` : NOME_DO_CANAL[v.canal]);

/** Planilha da lista de vendas (";" para o Excel em pt-BR). */
export function vendasCsv(lista: VendaDetalhada[]): string {
  const n = (v: number) => v.toFixed(2).replace('.', ',');
  const quando = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  const linhas = [['Quando', 'Pedido', 'Onde', 'Cliente', 'Atendente', 'Itens', 'Desconto', 'Entrega', 'Total', 'Pagamento'].join(';')];
  for (const v of lista)
    linhas.push(
      [
        quando(v.em),
        v.numeros.map((x) => `#${x}`).join(' '),
        ondeFoi(v),
        v.cliente ?? '',
        v.atendente ?? '',
        v.itens.map((i) => `${i.quantidade}x ${i.descricao}`).join(', ').replace(/;/g, ','),
        n(v.desconto),
        n(v.entrega),
        n(v.valor),
        v.pagamentos.map((p) => `${p.meio} ${n(p.valor)}`).join(', '),
      ].join(';'),
    );
  return '\uFEFF' + linhas.join('\r\n');
}

export interface ReportPeriod {
  label: string;
  sub: string;
  fat: number;
  prev: number;
  prevLabel: string;
  aberto: number;
  desp: number;
  pedidos: number;
  tableTitle: string;
  colLabel: string;
  /** [rótulo, pedidos, almoço, total] */
  rows: Array<[string, number, number, number]>;
  receb: Array<[string, number]>;
  top: Array<[string, number, number]>;
  /** Com a API: recebido de fato no período (FIN-058), em vez de faturamento − em aberto. */
  recebido?: number;
  /** REL-005: caixa por turno, entregadores e serviço e gorjeta do mesmo período. */
  extras?: RelatoriosExtras;
}

export interface RelatoriosExtras {
  caixa: Array<{ id: string; quando: string; operador: string; vendas: number; sangrias: number; despesas: number; esperado: number | null; contado: number | null; diferenca: number | null; justificativa: string | null; reconhecido: boolean }>;
  entregadores: Array<{ nome: string; entregas: number; remuneracao: number; pago: number; deve: number }>;
  servico: Record<'servico' | 'gorjeta', { recebido: number; repassado: number; disponivel: number; porPessoa: Array<{ nome: string; valor: number }> }>;
}

/** REL-007 (e): um caixa aberto no relatório. Valores em reais; horas em ISO. */
export interface CaixaDoRelatorio {
  id: string;
  periodo: 'dia' | 'noite';
  operador: string;
  abertoEm: string;
  fechadoEm: string | null;
  fechadoPor: string | null;
  fundo: number;
  movimentos: Array<{ id: string; em: string; tipo: string; descricao: string; valor: number; autor: string; revertido: boolean; lancadoDepois: boolean }>;
  esperado: number | null;
  contado: number | null;
  primeiraContagem: number | null;
  diferenca: number | null;
  justificativa: string | null;
  reconhecido: boolean;
  foraDaGaveta: Array<{ nome: string; valor: number }>;
}

/** REL-007 (f): cada entrega do período, com quem levou. Valores em reais; horas em ISO. */
export interface EntregaDetalhada {
  id: string;
  numero: number;
  etapa: string;
  cliente: string | null;
  endereco: string | null;
  feitoEm: string;
  saiuEm: string | null;
  entregueEm: string | null;
  /** Da última saída até a entrega. */
  minutos: number | null;
  entregador: string | null;
  /** Todos que levaram, na ordem (voltou e saiu de novo, ou passou para outro). */
  levaram: string[];
  taxa: number;
  remuneracao: number;
  total: number;
  pagamento: Array<{ meio: string; valor: number }>;
  pagamentoCombinado: string | null;
  historico: Array<{ em: string; texto: string }>;
}

/** LOG-001: uma alteração do sistema, como a aba Logs mostra. */
export interface RegistroLog {
  id: number;
  /** ISO. */
  em: string;
  autor: string;
  autorizador: string | null;
  acao: string;
  /** "cancelou o pedido"; o alvo vem logo depois. */
  texto: string;
  alvo: string | null;
  assunto: string | null;
  motivo: string | null;
  /** Campo a campo, quando há antes e depois. */
  mudancas: Array<{ campo: string; antes: unknown; depois: unknown }>;
  antes: unknown;
  depois: unknown;
}
export interface FiltrosLog {
  periodo: PeriodoRel;
  pessoa?: string;
  assunto?: string;
  busca?: string;
  comMotivo?: boolean;
  pagina: number;
}
export interface PaginaDeLogs {
  total: number;
  pagina: number;
  porPagina: number;
  registros: RegistroLog[];
  pessoas: Array<{ id: string; nome: string }>;
  assuntos: Array<{ id: string; nome: string }>;
}

/** "preco_centavos" → "preço"; valores em centavos viram reais na tela. */
export const nomeDoCampo = (c: string) =>
  c
    .replace(/_centavos$/, '')
    .replace(/_/g, ' ')
    .replace(/\bpreco\b/, 'preço')
    .replace(/\bdescricao\b/, 'descrição')
    .replace(/\bobservacao\b/, 'observação')
    .replace(/\bendereco\b/, 'endereço')
    .replace(/\bnumero\b/, 'número');

/** O nome de cada tipo de lançamento do caixa, como na tela do Caixa. */
export const ROTULO_MOVIMENTO: Record<string, string> = {
  suprimento: 'Adição de troco',
  sangria: 'Sangria',
  despesa: 'Pagamento de despesa',
  venda: 'Vendas em dinheiro',
  devolucao_entregador: 'Dinheiro devolvido pelo entregador',
  reversao: 'Lançamento desfeito',
  devolucao_cliente: 'Devolução ao cliente',
  remuneracao_entregador: 'Remuneração do entregador',
  recebimento_fiado: 'Recebimento de fiado',
  repasse_funcionario: 'Pagamento a funcionário',
  adiantamento: 'Adiantamento a funcionário',
  retirada_pessoal: 'Retirada pessoal',
  fundo_entregador: 'Fundo de troco do entregador',
  devolucao_fundo: 'Fundo de troco devolvido',
};

/** Entrou e saiu da gaveta por tipo, sem o que foi desfeito (o desfeito e a correção se anulam). */
export function resumoDoCaixa(c: CaixaDoRelatorio) {
  const validos = c.movimentos.filter((m) => !m.revertido && m.tipo !== 'reversao');
  const somar = (lista: typeof validos) => {
    const m = new Map<string, number>();
    for (const x of lista) m.set(ROTULO_MOVIMENTO[x.tipo] ?? x.tipo, Math.round(((m.get(ROTULO_MOVIMENTO[x.tipo] ?? x.tipo) ?? 0) + x.valor) * 100) / 100);
    return [...m.entries()].map(([rotulo, valor]) => ({ rotulo, valor }));
  };
  const entrou = somar(validos.filter((m) => m.valor > 0));
  const saiu = somar(validos.filter((m) => m.valor < 0));
  return { entrou, saiu, totalEntrou: entrou.reduce((t, x) => t + x.valor, 0), totalSaiu: saiu.reduce((t, x) => t + x.valor, 0) };
}

/** Variação percentual com 1 casa (ex.: 5,9). */
export const variacao = (atual: number, anterior: number) => (anterior > 0 ? Math.round((atual / anterior - 1) * 1000) / 10 : 0);

/** "+5,9%" ou "−3,2%". */
export const variacaoTexto = (v: number) => `${v >= 0 ? '+' : '−'}${String(Math.abs(v)).replace('.', ',')}%`;

export const totalAlmoco = (p: ReportPeriod) => p.rows.reduce((t, r) => t + r[2], 0);

/** Planilha CSV (separador ";" para abrir direto no Excel em pt-BR). */
export function toCsv(p: ReportPeriod): string {
  const n = (v: number) => v.toFixed(2).replace('.', ',');
  const lines = [[p.colLabel, 'Pedidos', 'Almoço', 'Noite', 'Faturamento'].join(';')];
  for (const [label, ped, alm, tot] of p.rows) lines.push([label, ped, n(alm), n(tot - alm), n(tot)].join(';'));
  const alm = totalAlmoco(p);
  lines.push(['Total', p.pedidos, n(alm), n(p.fat - alm), n(p.fat)].join(';'));
  return '﻿' + lines.join('\r\n');
}
