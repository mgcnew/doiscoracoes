/** Pedidos fictícios do Claude Design (sábado 28/11, 20h40). */
import type { HistoryEntry, Mesa, Order, OrderItem } from '@/domain/pedidos';

// PED-005: bebidas não vão para a cozinha.
const BEBIDA = /coca|guaraná|cerveja|suco|refrigerante|água/i;
const I = (q: number, nome: string, obs?: string, preco?: number, status?: OrderItem['status']): OrderItem => ({ q, nome, obs, preco, status, ...(BEBIDA.test(nome) && { semCozinha: true }) });

/** Pedidos em andamento (quadro do salão e da cozinha). */
export const LIVE_ORDERS: Order[] = [
  { id: 1051, stage: 'aguardando', tipo: 'delivery', onde: 'Delivery', quem: 'Luciana Moraes, pelo cardápio digital', cliente: 'Luciana', tel: '(35) 99812-4470', hora: '20h38', tempo: 'há 2 min', itens: [I(1, 'Pizza G portuguesa', 'Sem cebola', 72.9), I(1, 'Coca-Cola 2 L', undefined, 14)], pag: 'Dinheiro na entrega, troco para R$ 100,00', total: 94.9, timeline: [{ hora: '20h38', evento: 'Recebido pelo cardápio digital' }] },
  { id: 1052, stage: 'preparo', tipo: 'balcao', onde: 'Balcão', quem: 'Sônia', hora: '20h39', tempo: 'há 1 min', minutos: 1, itens: [I(1, 'Pizza M mussarela', undefined, 44.9)], pag: 'Pago no Pix', total: 44.9, timeline: [{ hora: '20h39', evento: 'Recebido por Camila' }] },
  { id: 1049, stage: 'preparo', tipo: 'mesa', mesa: 7, onde: 'Mesa 7', quem: 'Garçom Paulo', hora: '20h12', tempo: 'há 14 min', minutos: 14,
    itens: [I(1, 'Pizza G calabresa', undefined, 64.9, 'cozinha'), I(1, 'Pizza M frango com catupiry', 'Borda de catupiry', 54.9, 'cozinha'), I(2, 'Suco de laranja', undefined, 9.9, 'servido')],
    conta: [{ descricao: '1x Pizza G calabresa', valor: 64.9, status: 'cozinha' }, { descricao: '1x Pizza M frango com catupiry', valor: 54.9, status: 'cozinha' }, { descricao: '1x Borda de catupiry', valor: 6.9, status: 'cozinha' }, { descricao: '2x Suco de laranja 500 ml', valor: 19.8, status: 'servido' }],
    pag: 'Paga ao fechar a mesa', total: 146.5, timeline: [{ hora: '20h12', evento: 'Mesa aberta por Paulo' }, { hora: '20h26', evento: 'Em preparo' }] },
  { id: 1048, stage: 'preparo', tipo: 'delivery', onde: 'Delivery', quem: 'Marcelo Teixeira, por telefone', cliente: 'Marcelo T.', hora: '20h29', tempo: 'há 11 min', minutos: 11, itens: [I(1, 'Pizza G frango com catupiry', undefined, 69.9), I(1, 'Pizza M chocolate', undefined, 47.9)], pag: 'Pago no Pix, taxa R$ 8,00', total: 110.0, timeline: [{ hora: '20h29', evento: 'Recebido por telefone' }] },
  { id: 1046, stage: 'preparo', tipo: 'mesa', mesa: 3, onde: 'Mesa 3', quem: 'Garçom Paulo', hora: '20h31', tempo: 'há 9 min', minutos: 9, itens: [I(1, 'Pizza G quatro queijos', 'Bem passada', 74.9), I(2, 'Cerveja 600 ml', undefined, 14.9)], pag: 'Paga ao fechar a mesa', total: 118.8, timeline: [{ hora: '20h31', evento: 'Recebido por Paulo' }] },
  { id: 1050, stage: 'pronto', tipo: 'balcao', onde: 'Balcão', quem: 'Rodrigo', hora: '20h18', tempo: 'pronto há 3 min', itens: [I(1, 'Pizza M marguerita', undefined, 52.9)], pag: 'Cartão de débito', total: 52.9, timeline: [{ hora: '20h18', evento: 'Recebido' }, { hora: '20h37', evento: 'Pronto' }] },
  { id: 1045, stage: 'pronto', tipo: 'delivery', onde: 'Delivery', quem: 'Patrícia Andrade, Rua das Palmeiras, 58', cliente: 'Patrícia', endereco: 'Rua das Palmeiras, 58', hora: '20h05', tempo: 'pronto há 1 min', itens: [I(1, 'Pizza G portuguesa'), I(1, 'Pizza G calabresa'), I(1, 'Guaraná 2 L')], pag: 'Cartão na entrega, taxa R$ 8,00', total: 140.0, timeline: [{ hora: '20h05', evento: 'Recebido' }, { hora: '20h39', evento: 'Pronto' }] },
  { id: 1047, stage: 'entrega', tipo: 'delivery', onde: 'Delivery', quem: 'Ana Paula S., com Marcos', entregador: 'Marcos', hora: '19h58', tempo: 'saiu 20h22', itens: [I(2, 'Pizza G'), I(1, 'Guaraná 2 L')], pag: 'Dinheiro, taxa R$ 8,00', total: 126.0, timeline: [{ hora: '20h22', evento: 'Saiu com Marcos' }] },
  { id: 1044, stage: 'entrega', tipo: 'delivery', onde: 'Delivery', quem: 'Bruno Carvalho, com Marcos', entregador: 'Marcos', hora: '20h10', tempo: 'saiu 20h22', itens: [I(1, 'Pizza G calabresa'), I(1, 'Coca-Cola 2 L')], pag: 'Dinheiro, taxa R$ 8,00', total: 88.0, timeline: [{ hora: '20h22', evento: 'Saiu com Marcos' }] },
  { id: 1043, stage: 'entrega', tipo: 'delivery', onde: 'Delivery', quem: 'Helena Rocha, com Diego', entregador: 'Diego', hora: '19h52', tempo: 'saiu 20h15', itens: [I(1, 'Pizza G marguerita')], pag: 'Pago no Pix, taxa R$ 8,00', total: 72.0, timeline: [{ hora: '20h15', evento: 'Saiu com Diego' }] },
];

type H = [number, string, Order['tipo'], string, string, string, number, 'concluido' | 'recusado' | 'mesa_aberta', Array<[string, string]>, Array<[string, string]>];

/** Pedidos já encerrados no dia (tela "Histórico de pedidos"). */
const HIST: H[] = [
  [1042, '20h02', 'delivery', 'Delivery', 'Fernanda L., por telefone, com Diego', 'Pix', 85.9, 'concluido', [['Pizza G mussarela', 'R$ 59,90'], ['Guaraná 2 L', 'R$ 12,00'], ['Taxa de entrega', 'R$ 8,00'], ['Refrigerante lata', 'R$ 6,00']], [['20h02', 'Recebido por Camila'], ['20h03', 'Confirmado'], ['20h24', 'Pronto'], ['20h26', 'Saiu com Diego'], ['20h41', 'Entregue']]],
  [1041, '19h55', 'mesa', 'Mesa 4', 'Garçom Paulo', 'Débito e dinheiro', 132.7, 'concluido', [['Pizza G portuguesa', 'R$ 72,90'], ['Pizza M chocolate', 'R$ 47,90'], ['2 refrigerantes lata', 'R$ 12,00']], [['19h55', 'Recebido por Paulo'], ['19h56', 'Em preparo'], ['20h18', 'Servido'], ['20h37', 'Pago, débito R$ 100,00 e dinheiro R$ 32,70']]],
  [1040, '19h48', 'delivery', 'Delivery', 'Cardápio digital, endereço fora da área', '—', 68.9, 'recusado', [['Pizza G calabresa', 'R$ 54,90'], ['Taxa', 'não calculada'], ['Coca-Cola 2 L', 'R$ 14,00']], [['19h48', 'Recebido pelo cardápio digital'], ['19h50', 'Recusado por Camila: fora da área de entrega']]],
  [1039, '19h31', 'delivery', 'Delivery', 'Jorge M., com Marcos', 'Dinheiro', 95.9, 'concluido', [['Pizza G frango com catupiry', 'R$ 69,90'], ['Coca-Cola 2 L', 'R$ 14,00'], ['Taxa de entrega', 'R$ 12,00']], [['19h31', 'Recebido'], ['19h32', 'Confirmado'], ['19h50', 'Saiu com Marcos'], ['19h52', 'Dinheiro devolvido ao caixa, R$ 95,90']]],
  [1038, '19h20', 'balcao', 'Balcão', 'Retirado por Gustavo', 'Pix', 44.9, 'concluido', [['Pizza M mussarela', 'R$ 44,90']], [['19h20', 'Recebido'], ['19h38', 'Pronto'], ['19h41', 'Retirado']]],
  [1037, '19h05', 'mesa', 'Mesa 2', 'Garçom Paulo', 'Em aberto', 88.4, 'mesa_aberta', [['Pizza G calabresa', 'R$ 64,90'], ['Cerveja 600 ml', 'R$ 14,90'], ['Água sem gás', 'R$ 4,00'], ['Refrigerante lata', 'R$ 4,60 (promoção)']], [['19h05', 'Mesa aberta por Paulo'], ['19h30', 'Servido']]],
  [1021, '13h12', 'balcao', 'Balcão', 'Sônia Ribeiro', 'Dinheiro', 24.9, 'concluido', [['Marmitex grande, sem farofa', 'R$ 24,90']], [['13h12', 'Recebido'], ['13h20', 'Retirado']]],
  [1015, '12h40', 'mesa', 'Mesa 6', 'Garçom Paulo', 'Vale-refeição', 63.7, 'concluido', [['2 pratos do dia', 'R$ 53,80'], ['Suco de laranja 500 ml', 'R$ 9,90']], [['12h40', 'Recebido'], ['13h25', 'Pago no vale-refeição']]],
];

export const HISTORY: HistoryEntry[] = HIST.map(([id, hora, tipo, onde, quem, pag, total, situacao, itens, tl]) => ({
  id, hora, tipo, onde, quem, pag, total, situacao,
  itens: itens.map(([descricao, valor]) => ({ descricao, valor })),
  timeline: tl.map(([h, evento]) => ({ hora: h, evento })),
}));

/** Total de pedidos do dia informado no histórico do design. */
export const PEDIDOS_NO_DIA = 97;

export const REFUSE_REASONS = ['Endereço fora da área de entrega', 'Item indisponível', 'Restaurante fechando', 'Pedido duplicado', 'Outro motivo'];

/** Mesas do salão (tela do garçom). Totais de mesas sem pedido detalhado no design. */
export const MESAS: Mesa[] = Array.from({ length: 12 }, (_, i) => {
  const n = i + 1;
  const map: Record<number, { estado: 'ocupada' | 'conta'; total: number; pedidoId?: number }> = {
    2: { estado: 'ocupada', total: 88.4, pedidoId: 1037 },
    3: { estado: 'ocupada', total: 118.8, pedidoId: 1046 },
    5: { estado: 'ocupada', total: 76.9 },
    7: { estado: 'ocupada', total: 146.5, pedidoId: 1049 },
    9: { estado: 'conta', total: 212.3 },
  };
  // 10% de serviço; a mesa 3 tem um pedido pronto para servir.
  // MES-003: na demonstração, as mesas 1 a 4 são redondas de 2, a 6 e a 12 retangulares de 6 e 8; a 5 chamou o garçom.
  const desenho = n <= 4 ? { formato: 'redonda' as const, lugares: 2 as const } : n === 6 ? { formato: 'retangular' as const, lugares: 6 as const } : n === 12 ? { formato: 'retangular' as const, lugares: 8 as const } : { formato: 'quadrada' as const, lugares: 4 as const };
  const abertaEm = map[n] ? new Date(Date.now() - (20 + n * 9) * 60_000).toISOString() : null;
  return map[n]
    ? { n, ...map[n], ...desenho, abertaEm, garcom: n === 5, totalComServico: Math.round(map[n].total * 110) / 100, ...(n === 3 && { prontos: 1 }) }
    : { n, estado: 'livre' as const, ...desenho, abertaEm: null };
});
