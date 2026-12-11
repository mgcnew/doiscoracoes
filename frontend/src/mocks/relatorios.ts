import type { CaixaDoRelatorio, EntregaDetalhada, RegistroLog, RelatoriosExtras, ReportKey, ReportPeriod, VendasDetalhadas } from '@/domain/relatorios';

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
    { id: 'cx-rafael', quando: '28/11 18h02', operador: 'Rafael', vendas: 1386.5, sangrias: 800, despesas: 64, esperado: 722.5, contado: null, diferenca: null, justificativa: null, reconhecido: false },
    { id: 'cx-juliana', quando: '28/11 10h40', operador: 'Juliana', vendas: 1104, sangrias: 600, despesas: 48, esperado: 656, contado: 650, diferenca: -6, justificativa: null, reconhecido: false },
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

/** REL-007: vendas da demonstração, item por item (valores em reais). */
const em = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`).toISOString();
export const VENDAS_DETALHADAS: VendasDetalhadas = {
  vendas: [
    {
      id: 'v1', numeros: [1052], canal: 'delivery', mesa: null, em: em('2026-11-22', '20:41'), turno: 'noite', cliente: 'Luciana Moraes', atendente: 'Camila',
      itens: [{ descricao: 'Pizza G portuguesa', quantidade: 1, total: 72.9 }, { descricao: 'Coca-Cola 2 L', quantidade: 1, total: 14 }],
      desconto: 0, entrega: 8, valor: 94.9, pagamentos: [{ meio: 'Dinheiro', valor: 94.9 }],
    },
    {
      id: 'v2', numeros: [1049, 1050], canal: 'salao', mesa: 7, em: em('2026-11-22', '20:15'), turno: 'noite', cliente: null, atendente: 'Paulo',
      itens: [{ descricao: 'meio Calabresa e meio Mussarela, Grande', quantidade: 1, total: 64.9 }, { descricao: 'Guaraná 2 L', quantidade: 1, total: 12 }, { descricao: 'Cerveja 600 ml', quantidade: 2, total: 29.8 }],
      desconto: 0, entrega: 0, valor: 106.7, pagamentos: [{ meio: 'Pix', valor: 117.37 }],
    },
    {
      id: 'v3', numeros: [1047], canal: 'balcao', mesa: null, em: em('2026-11-22', '19:58'), turno: 'noite', cliente: 'Jorge', atendente: 'Rafael',
      itens: [{ descricao: 'Pizza M mussarela', quantidade: 1, total: 44.9 }],
      desconto: 4.49, entrega: 0, valor: 40.41, pagamentos: [{ meio: 'Cartão de débito', valor: 40.41 }],
    },
    {
      id: 'v4', numeros: [1031], canal: 'retirada', mesa: null, em: em('2026-11-21', '12:20'), turno: 'almoco', cliente: 'Andreia', atendente: 'Camila',
      itens: [{ descricao: 'Marmitex grande', quantidade: 2, total: 49.8 }],
      desconto: 0, entrega: 0, valor: 49.8, pagamentos: [{ meio: 'Vale-refeição', valor: 49.8 }],
    },
  ],
  cancelados: [{ id: 'c1', numero: 1048, canal: 'delivery', mesa: null, etapa: 'cancelado', cliente: 'Marcos Lima', em: em('2026-11-22', '20:02'), motivo: 'Cliente desistiu', valor: 64.9 }],
  produtos: [
    { produto: 'Portuguesa', categoria: 'Pizzas', quantidade: 1, total: 72.9 },
    { produto: 'Marmitex grande', categoria: 'Refeições', quantidade: 2, total: 49.8 },
    { produto: 'Mussarela', categoria: 'Pizzas', quantidade: 1.5, total: 77.35 },
    { produto: 'Calabresa', categoria: 'Pizzas', quantidade: 0.5, total: 32.45 },
    { produto: 'Cerveja 600 ml', categoria: 'Bebidas', quantidade: 2, total: 29.8 },
    { produto: 'Coca-Cola 2 L', categoria: 'Bebidas', quantidade: 1, total: 14 },
    { produto: 'Guaraná 2 L', categoria: 'Bebidas', quantidade: 1, total: 12 },
  ].sort((a, b) => b.total - a.total),
};

/** REL-007 (e): o caixa da Juliana, aberto, na demonstração. */
export const CAIXAS_DO_RELATORIO: Record<string, CaixaDoRelatorio> = {
  'cx-juliana': {
    id: 'cx-juliana', periodo: 'dia', operador: 'Juliana', abertoEm: em('2026-11-28', '10:40'), fechadoEm: em('2026-11-28', '17:55'), fechadoPor: 'Juliana', fundo: 200,
    movimentos: [
      { id: 'm1', em: em('2026-11-28', '12:31'), tipo: 'venda', descricao: 'Pedido #1031', valor: 49.8, autor: 'Juliana', revertido: false, lancadoDepois: false },
      { id: 'm2', em: em('2026-11-28', '13:10'), tipo: 'venda', descricao: 'Mesa 4', valor: 1054.2, autor: 'Juliana', revertido: false, lancadoDepois: false },
      { id: 'm3', em: em('2026-11-28', '14:02'), tipo: 'despesa', descricao: 'Gás (Mercado)', valor: -48, autor: 'Juliana', revertido: false, lancadoDepois: false },
      { id: 'm4', em: em('2026-11-28', '15:20'), tipo: 'sangria', descricao: 'Para o cofre', valor: -600, autor: 'Valdeci', revertido: false, lancadoDepois: false },
    ],
    esperado: 656, contado: 650, primeiraContagem: 650, diferenca: -6, justificativa: null, reconhecido: false,
    foraDaGaveta: [{ nome: 'Pix', valor: 812.4 }, { nome: 'Cartão de crédito', valor: 420 }, { nome: 'Cartão de débito', valor: 233.5 }, { nome: 'Vale-refeição', valor: 49.8 }, { nome: 'Com os entregadores', valor: 0 }],
  },
};

/** REL-007 (f): entregas da demonstração; a da Andreia voltou e saiu de novo com outro entregador. */
export const ENTREGAS_DO_RELATORIO: EntregaDetalhada[] = [
  {
    id: 'e1', numero: 1052, etapa: 'concluido', cliente: 'Luciana Moraes', endereco: 'Rua Tiradentes, 1.120, Centro', feitoEm: em('2026-11-22', '20:05'), saiuEm: em('2026-11-22', '20:22'), entregueEm: em('2026-11-22', '20:41'),
    minutos: 19, entregador: 'Marcos', levaram: ['Marcos'], taxa: 8, remuneracao: 8, total: 94.9, pagamento: [{ meio: 'Dinheiro', valor: 94.9 }], pagamentoCombinado: 'Dinheiro na entrega, troco para 100,00',
    historico: [{ em: em('2026-11-22', '20:22'), texto: 'Saiu com Marcos' }, { em: em('2026-11-22', '20:41'), texto: 'Entregue' }],
  },
  {
    id: 'e2', numero: 1044, etapa: 'concluido', cliente: 'Andreia Lopes', endereco: 'Rua das Acácias, 214, Jardim Paulista', feitoEm: em('2026-11-22', '19:10'), saiuEm: em('2026-11-22', '19:58'), entregueEm: em('2026-11-22', '20:12'),
    minutos: 14, entregador: 'Diego', levaram: ['Marcos', 'Diego'], taxa: 10, remuneracao: 8, total: 76.9, pagamento: [{ meio: 'Pix', valor: 76.9 }], pagamentoCombinado: 'Pix na entrega',
    historico: [
      { em: em('2026-11-22', '19:32'), texto: 'Saiu com Marcos' },
      { em: em('2026-11-22', '19:51'), texto: 'Voltou da rua sem entregar: cliente não atendeu (Marcos)' },
      { em: em('2026-11-22', '19:58'), texto: 'Saiu com Diego, com nova taxa de entrega de R$ 2,00' },
      { em: em('2026-11-22', '20:12'), texto: 'Entregue' },
    ],
  },
  {
    id: 'e3', numero: 1039, etapa: 'concluido', cliente: 'Roberto Silva', endereco: 'Av. Brasil, 88, Vila Nova', feitoEm: em('2026-11-21', '20:40'), saiuEm: em('2026-11-21', '21:02'), entregueEm: em('2026-11-21', '21:25'),
    minutos: 23, entregador: 'Diego', levaram: ['Diego'], taxa: 8, remuneracao: 8, total: 58.9, pagamento: [{ meio: 'Cartão de débito', valor: 58.9 }], pagamentoCombinado: 'Cartão na entrega',
    historico: [{ em: em('2026-11-21', '21:02'), texto: 'Saiu com Diego' }, { em: em('2026-11-21', '21:25'), texto: 'Entregue' }],
  },
];

/** LOG-001: registros da demonstração, espalhados pelos últimos dias (mais de 50, para ver as páginas). */
const PESSOAS_LOG = [
  { id: 'valdeci', nome: 'Valdeci' },
  { id: 'camila', nome: 'Camila' },
  { id: 'rafael', nome: 'Rafael' },
  { id: 'paulo', nome: 'Paulo' },
];
const MODELOS_LOG: Array<Omit<RegistroLog, 'id' | 'em' | 'autor'> & { autor: number }> = [
  { autor: 1, autorizador: null, acao: 'pedido.criar', texto: 'lançou o pedido', alvo: '#1052', assunto: 'pedidos', motivo: null, mudancas: [], antes: null, depois: { canal: 'delivery', cliente: 'Luciana Moraes' } },
  { autor: 0, autorizador: null, acao: 'produto.precos', texto: 'mudou os preços de', alvo: 'Calabresa', assunto: 'produtos', motivo: null, mudancas: [{ campo: 'preco_centavos', antes: 6490, depois: 6890 }], antes: { preco_centavos: 6490 }, depois: { preco_centavos: 6890 } },
  { autor: 2, autorizador: null, acao: 'caixa.sangria', texto: 'fez uma sangria', alvo: null, assunto: 'caixa', motivo: null, mudancas: [], antes: null, depois: { valor: 50000, destino: 'Cofre' } },
  { autor: 0, autorizador: null, acao: 'pedido.cancelar', texto: 'cancelou o pedido', alvo: '#1048', assunto: 'pedidos', motivo: 'Cliente desistiu', mudancas: [], antes: { etapa: 'preparo' }, depois: null },
  { autor: 3, autorizador: 'Valdeci', acao: 'conta.desconto', texto: 'deu desconto na conta', alvo: 'mesa 7', assunto: 'pagamentos', motivo: 'Cliente de sempre', mudancas: [], antes: null, depois: { tipo: 'percentual', valor: 1000 } },
  { autor: 1, autorizador: null, acao: 'cliente.alterar', texto: 'alterou o cadastro de', alvo: 'Luciana Moraes', assunto: 'clientes', motivo: null, mudancas: [{ campo: 'telefone', antes: '35998124470', depois: '35998124471' }], antes: { telefone: '35998124470' }, depois: { telefone: '35998124471' } },
  { autor: 0, autorizador: null, acao: 'produto.disponibilidade', texto: 'ligou ou desligou no cardápio', alvo: 'Atum', assunto: 'produtos', motivo: null, mudancas: [{ campo: 'disponivel', antes: true, depois: false }], antes: { disponivel: true }, depois: { disponivel: false } },
  { autor: 2, autorizador: null, acao: 'caixa.abrir', texto: 'abriu o caixa', alvo: null, assunto: 'caixa', motivo: null, mudancas: [], antes: null, depois: { fundo: 20000 } },
];
const agoraLog = Date.now();
export const LOGS_DEMO: RegistroLog[] = Array.from({ length: 64 }, (_, i) => {
  const m = MODELOS_LOG[i % MODELOS_LOG.length] as (typeof MODELOS_LOG)[number];
  return { ...m, id: 1000 - i, em: new Date(agoraLog - i * 47 * 60_000).toISOString(), autor: PESSOAS_LOG[m.autor]?.nome ?? '' };
});
export const LOGS_PESSOAS = PESSOAS_LOG;
export const LOGS_ASSUNTOS = [
  { id: 'pedidos', nome: 'Pedidos e mesas' },
  { id: 'caixa', nome: 'Caixa' },
  { id: 'pagamentos', nome: 'Pagamentos e contas' },
  { id: 'produtos', nome: 'Produtos e preços' },
  { id: 'promocoes', nome: 'Promoções' },
  { id: 'clientes', nome: 'Clientes' },
  { id: 'entregas', nome: 'Entregas' },
  { id: 'estoque', nome: 'Estoque e compras' },
  { id: 'financeiro', nome: 'Financeiro' },
  { id: 'equipe', nome: 'Equipe e acesso' },
  { id: 'configuracoes', nome: 'Configurações' },
  { id: 'entradas', nome: 'Entradas no sistema' },
];
