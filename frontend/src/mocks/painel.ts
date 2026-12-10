/** Dados fictícios do painel, copiados do Claude Design (sábado 28/11, 20h40). */
import type { BarKind, PainelData, SalesBar, SalesPeriod } from '@/domain/painel';

type RawBar = [string, number | null, BarKind?];
const bars = (raw: RawBar[], short?: (l: string) => string): SalesBar[] =>
  raw.map(([label, value, kind]) => ({ label, labelShort: short ? short(label) : label, value, kind: kind ?? 'value' }));
const hourShort = (l: string) => l.replace('h', '');
const dayShort = (l: string) => l.split(' ')[0] ?? l;

const HOJE: SalesPeriod = {
  key: 'hoje', label: 'Hoje', subtitle: 'Hoje, sábado 28/11, até 20h40', short: 'hoje até 20h40',
  faturamento: 4862.5, pedidos: 87, comparacao: '+10,3%', comparacaoTexto: 'sobre o sábado passado no mesmo horário',
  turnos: [
    { nome: 'Almoço', sub: 'restaurante', valor: 2318.4, pedidos: 52, status: 'Encerrado às 15h10' },
    { nome: 'Noite', sub: 'pizzaria', valor: 2544.1, pedidos: 35, status: 'Em andamento', live: true },
  ],
  recebimentos: [
    { forma: 'Pix', valor: 1986.0 }, { forma: 'Cartão de crédito', valor: 1120.4 }, { forma: 'Cartão de débito', valor: 742.6 },
    { forma: 'Dinheiro', valor: 693.5 }, { forma: 'Vale-refeição', valor: 128.0 },
  ],
  emAberto: 192.0, canais: { mesa: 38, balcao: 17, delivery: 32 }, despesas: 214.0,
  chartTitle: 'Vendas por hora', chartNote: 'Horas que ainda não chegaram', bands: true, unit: 'hora',
  bars: bars([
    ['11h', 186.0], ['12h', 742.8], ['13h', 864.2], ['14h', 412.4], ['15h', 113.0], ['16h', null, 'closed'], ['17h', null, 'closed'],
    ['18h', 214.5], ['19h', 806.4], ['20h', 1523.2, 'now'], ['21h', null, 'future'], ['22h', null, 'future'], ['23h', null, 'future'],
  ], hourShort),
};

const ONTEM: SalesPeriod = {
  key: 'ontem', label: 'Ontem', subtitle: 'Ontem, sexta-feira 27/11', short: 'ontem',
  faturamento: 5214.9, pedidos: 94, comparacao: '+6,9%', comparacaoTexto: 'sobre a sexta-feira anterior',
  turnos: [
    { nome: 'Almoço', sub: 'restaurante', valor: 2104.3, pedidos: 40 },
    { nome: 'Noite', sub: 'pizzaria', valor: 3110.6, pedidos: 54 },
  ],
  recebimentos: [
    { forma: 'Pix', valor: 2240.1 }, { forma: 'Cartão de crédito', valor: 1298.5 }, { forma: 'Cartão de débito', valor: 806.3 },
    { forma: 'Dinheiro', valor: 742.0 }, { forma: 'Vale-refeição', valor: 128.0 },
  ],
  emAberto: 0, canais: { mesa: 41, balcao: 15, delivery: 38 }, despesas: 1126.4,
  chartTitle: 'Vendas por hora', chartNote: '', bands: true, unit: 'hora',
  bars: bars([
    ['11h', 164.0], ['12h', 698.5], ['13h', 803.1], ['14h', 356.7], ['15h', 82.0], ['16h', null, 'closed'], ['17h', null, 'closed'],
    ['18h', 248.0], ['19h', 902.4], ['20h', 1086.3], ['21h', 612.9], ['22h', 214.0], ['23h', 47.0],
  ], hourShort),
};

const SEMANA: SalesPeriod = {
  key: 'semana', label: 'Semana passada', subtitle: 'Semana passada, de 16 a 22/11', short: 'semana passada',
  faturamento: 29544.9, pedidos: 538, comparacao: '+5,9%', comparacaoTexto: 'sobre a semana de 9 a 15/11',
  turnos: [
    { nome: 'Almoço', sub: 'restaurante', valor: 13902.6, pedidos: 262 },
    { nome: 'Noite', sub: 'pizzaria', valor: 15642.3, pedidos: 276 },
  ],
  recebimentos: [
    { forma: 'Pix', valor: 12106.3 }, { forma: 'Cartão de crédito', valor: 7388.4 }, { forma: 'Cartão de débito', valor: 4902.1 },
    { forma: 'Dinheiro', valor: 4348.1 }, { forma: 'Vale-refeição', valor: 800.0 },
  ],
  emAberto: 0, canais: { mesa: 214, balcao: 96, delivery: 228 }, despesas: 14236.9,
  chartTitle: 'Vendas por dia', chartNote: '', bands: false, unit: 'dia',
  bars: bars([
    ['Seg 16', 2986.4], ['Ter 17', 3104.2], ['Qua 18', 3318.9], ['Qui 19', 3642.1], ['Sex 20', 4876.2], ['Sáb 21', 6204.8], ['Dom 22', 5412.3],
  ], dayShort),
};

const MES: SalesPeriod = {
  key: 'mes', label: 'Mês', subtitle: 'Novembro, de 1 a 28/11', short: 'novembro até agora',
  faturamento: 109525.9, pedidos: 1994, comparacao: '+5,4%', comparacaoTexto: 'sobre 1 a 28 de outubro',
  turnos: [
    { nome: 'Almoço', sub: 'restaurante', valor: 51408.2, pedidos: 960 },
    { nome: 'Noite', sub: 'pizzaria', valor: 58117.7, pedidos: 1034 },
  ],
  recebimentos: [
    { forma: 'Pix', valor: 44912.6 }, { forma: 'Cartão de crédito', valor: 27205.3 }, { forma: 'Cartão de débito', valor: 18114.9 },
    { forma: 'Dinheiro', valor: 16101.1 }, { forma: 'Vale-refeição', valor: 3000.0 },
  ],
  emAberto: 192.0, canais: { mesa: 788, balcao: 352, delivery: 854 }, despesas: 64318.45,
  chartTitle: 'Vendas por semana', chartNote: '', bands: false, unit: 'semana',
  bars: bars([['1 a 7', 26418.7], ['8 a 14', 27640.1], ['15 a 21', 28336.5], ['22 a 28', 27130.6, 'now']]),
};

export const PAINEL: PainelData = {
  saudacao: 'Boa noite',
  dataHora: 'Sábado, 28 de novembro, 20h40',
  agora: {
    pizzariaAberta: { titulo: 'Pizzaria aberta', detalhe: 'desde as 18h. Almoço encerrado às 15h10', detalheCurto: 'desde as 18h' },
    caixa: { titulo: 'Caixa aberto por Rafael', tituloCurto: 'Caixa aberto', detalhe: 'às 17h48, fundo fixo de R$ 200,00', detalheCurto: 'Rafael, às 17h48' },
    pedidos: { titulo: '10 pedidos em andamento', detalhe: '1 aguardando confirmação' },
    entregas: { titulo: '3 entregas na rua', detalhe: 'Marcos (2) e Diego (1)' },
    taxasAcertar: { total: 104.0, detalhe: '(Marcos R$ 56,00 e Diego R$ 48,00)' },
    atualizadoAs: '20h40',
  },
  periods: { hoje: HOJE, ontem: ONTEM, semana: SEMANA, mes: MES },
  pipeline: [
    { label: 'Aguardando confirmação', labelShort: 'Aguardando', count: 1, tone: 'warning' },
    { label: 'Em preparo', labelShort: 'Em preparo', count: 4, tone: 'info' },
    { label: 'Pronto', labelShort: 'Pronto', count: 2, tone: 'success' },
    { label: 'Em entrega', labelShort: 'Em entrega', count: 3, tone: 'neutral' },
  ],
  orders: [
    { id: '1051', numero: '#1051', tipo: 'Delivery', quem: 'Luciana M., pelo cardápio digital', itens: 'Pizza G portuguesa, Coca-Cola 2 L', valor: 94.9, situacao: 'Aguardando confirmação', tempo: 'há 2 min', tempoCurto: 'há 2 min', tone: 'warning' },
    { id: '1050', numero: '#1050', tipo: 'Balcão', quem: 'Rodrigo', itens: 'Pizza M marguerita', valor: 52.9, situacao: 'Pronto', tempo: 'aguardando retirada há 3 min', tempoCurto: 'há 3 min', tone: 'success' },
    { id: '1049', numero: '#1049', tipo: 'Mesa 7', quem: 'Garçom Paulo', itens: 'Pizza G calabresa, Pizza M frango com catupiry, 2 sucos', valor: 146.5, situacao: 'Em preparo', tempo: 'há 14 min', tempoCurto: 'há 14 min', tone: 'info' },
    { id: '1046', numero: '#1046', tipo: 'Mesa 3', quem: 'Garçom Paulo', itens: 'Pizza G quatro queijos, 2 cervejas 600 ml', valor: 118.8, situacao: 'Em preparo', tempo: 'há 9 min', tempoCurto: 'há 9 min', tone: 'info' },
    { id: '1047', numero: '#1047', tipo: 'Delivery', quem: 'Ana Paula S., Rua das Acácias, 214', itens: '2 pizzas G, Guaraná 2 L', valor: 126.0, situacao: 'Em entrega', tempo: 'com Marcos desde 20h22', tempoCurto: 'desde 20h22', tone: 'neutral' },
  ],
  alerts: [
    { tipo: 'contas', itens: ['gas-facil'], title: 'Conta vencida', text: 'Gás Fácil Distribuidora, R$ 640,00. Venceu quinta, 26/11.', textShort: 'Gás Fácil, R$ 640,00, desde 26/11', action: 'Ver conta', to: '/financeiro/contas', icon: 'alerta', tone: 'danger' },
    { tipo: 'estoque', itens: ['mussarela', 'coca-2l'], title: 'Estoque baixo', text: 'Mussarela 3,200 kg e Coca-Cola 2 L com 6 unidades.', textShort: 'Mussarela e Coca-Cola 2 L', action: 'Ver estoque', to: '/estoque', icon: 'estoque', tone: 'warning' },
    { tipo: 'nota', itens: ['nf-serra'], title: 'Nota fiscal para conferir', text: 'Compra da Distribuidora Serra Bebidas chegou às 16h12.', textShort: 'Distribuidora Serra Bebidas', action: 'Conferir compra', to: '/compras/nota-fiscal', icon: 'nota', tone: 'info' },
    { tipo: 'caixa', itens: ['caixa-tarde'], title: 'Caixa da tarde com diferença', text: 'Juliana fechou com R$ 12,00 a menos e registrou justificativa.', textShort: 'Juliana, R$ 12,00 a menos, justificado', action: 'Ver fechamento', to: '/caixa', icon: 'caixa', tone: 'neutral' },
  ],
  bills: {
    ate: 'quarta, 02/12',
    ateCurto: '02/12',
    groups: [
      { title: 'Quinta-feira, 26/11', titleShort: 'Qui, 26/11', late: true, rows: [{ fornecedor: 'Gás Fácil Distribuidora', descricao: 'Boleto, gás GLP', valor: 640.0, boleto: true }] },
      {
        title: 'Segunda-feira, 30/11', titleShort: 'Segunda, 30/11', late: false,
        rows: [
          { fornecedor: 'Distribuidora Serra Bebidas', descricao: 'Boleto da NF 4821', valor: 1840.0, boleto: true },
          { fornecedor: 'Laticínios Bom Pasto', descricao: 'Boleto, parcela 2 de 3', valor: 2160.0, boleto: true },
          { fornecedor: 'Energia elétrica', descricao: 'Conta de novembro', valor: 1378.55, boleto: true },
        ],
      },
      { title: 'Quarta-feira, 02/12', titleShort: 'Quarta, 02/12', late: false, rows: [{ fornecedor: 'Aluguel do salão', descricao: 'Transferência mensal', valor: 4500.0, boleto: false }] },
    ],
  },
  projecao: { titulo: 'Projeção para segunda, 30/11', contasAPagar: 5378.55, saldoInformado: 3900.0, saldoInformadoPor: 'Vanessa', saldoInformadoEm: '27/11' },
};
