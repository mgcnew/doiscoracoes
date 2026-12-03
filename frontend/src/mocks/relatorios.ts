import type { RelatoriosExtras, ReportKey, ReportPeriod } from '@/domain/relatorios';

export const REPORTS: Record<ReportKey, ReportPeriod> = {
  semana: {
    label: 'Semana passada', sub: 'De 16 a 22 de novembro, comparado com 9 a 15 de novembro', fat: 29544.9, prev: 27902.4, prevLabel: 'semana anterior', aberto: 0, desp: 14236.9, pedidos: 538,
    tableTitle: 'Vendas por dia', colLabel: 'Dia',
    rows: [['Segunda, 16/11', 56, 1684.2, 2986.4], ['Terça, 17/11', 58, 1712.4, 3104.2], ['Quarta, 18/11', 62, 1802.6, 3318.9], ['Quinta, 19/11', 66, 1866.3, 3642.1], ['Sexta, 20/11', 88, 1947.5, 4876.2], ['Sábado, 21/11', 112, 2412.8, 6204.8], ['Domingo, 22/11', 96, 2476.8, 5412.3]],
    receb: [['Pix', 12106.3], ['Cartão de crédito', 7388.4], ['Cartão de débito', 4902.1], ['Dinheiro', 4348.1], ['Vale-refeição', 800.0]],
    top: [['Pizza G calabresa', 96, 6230.4], ['Pizza G frango com catupiry', 71, 4962.9], ['Marmitex grande', 188, 4681.2], ['Prato do dia', 142, 3819.8], ['Pizza G portuguesa', 48, 3499.2], ['Coca-Cola 2 L', 164, 2296.0]],
  },
  mes: {
    label: 'Novembro', sub: 'De 1 a 28 de novembro, comparado com 1 a 28 de outubro', fat: 109525.9, prev: 103880.4, prevLabel: 'outubro, mesmos dias', aberto: 192.0, desp: 64318.45, pedidos: 1994,
    tableTitle: 'Vendas por semana', colLabel: 'Semana',
    rows: [['1 a 7/11', 482, 12402.1, 26418.7], ['8 a 14/11', 503, 12996.4, 27640.1], ['15 a 21/11', 518, 13120.5, 28336.5], ['22 a 28/11', 491, 12889.2, 27130.6]],
    receb: [['Pix', 44912.6], ['Cartão de crédito', 27205.3], ['Cartão de débito', 18114.9], ['Dinheiro', 16101.1], ['Vale-refeição', 3000.0]],
    top: [['Pizza G calabresa', 402, 26089.8], ['Pizza G frango com catupiry', 288, 20131.2], ['Marmitex grande', 760, 18924.0], ['Prato do dia', 590, 15871.0], ['Pizza G portuguesa', 201, 14652.9], ['Coca-Cola 2 L', 690, 9660.0]],
  },
};

/** Demonstração dos relatórios de caixa, entregadores e serviço (dados inventados, coerentes com o design). */
const EXTRAS: RelatoriosExtras = {
  caixa: [
    { quando: '28/11 18h02', operador: 'Rafael', vendas: 1386.5, sangrias: 800, despesas: 64, esperado: 722.5, contado: null, diferenca: null, justificativa: null, reconhecido: false },
    { quando: '28/11 10h40', operador: 'Juliana', vendas: 1104, sangrias: 600, despesas: 48, esperado: 656, contado: 650, diferenca: -6, justificativa: null, reconhecido: false },
  ],
  entregadores: [
    { nome: 'Diego', entregas: 31, remuneracao: 248, pago: 192, deve: 0 },
    { nome: 'Marcos', entregas: 38, remuneracao: 304, pago: 248, deve: 214 },
  ],
  servico: {
    servico: { recebido: 1486.5, repassado: 1200, disponivel: 286.5, porPessoa: [{ nome: 'Paulo', valor: 1200 }] },
    gorjeta: { recebido: 132, repassado: 100, disponivel: 32, porPessoa: [{ nome: 'Paulo', valor: 100 }] },
  },
};
for (const k of Object.keys(REPORTS) as Array<keyof typeof REPORTS>) REPORTS[k].extras = EXTRAS;
