import { describe, expect, it } from 'vitest';
import { contasPedidas, ehGarcom, lancadosNovos, pedidosNovos, prontosNovos, recebePedidoNovo, recebePronto, tituloComContagem } from './avisos';
import type { Mesa, Order } from './pedidos';
import type { StaffUser } from './user';

const pessoa = (id: string, profile: StaffUser['profile'], homePath?: string): StaffUser => ({ id, initials: 'X', name: id, roleLabel: '', profile, avatar: 'neutral', homeLabel: '', ...(homePath && { homePath }) });
const paulo = pessoa('paulo', 'atendente');
const camila = pessoa('camila', 'atendente', '/pedidos');
const rafael = pessoa('rafael', 'caixa');
const marcos = pessoa('marcos', 'entregador');

const pedido = (id: number, extra: Partial<Order>): Order => ({ id, stage: 'preparo', tipo: 'mesa', onde: 'Mesa 7', quem: '', hora: '', tempo: '', itens: [{ q: 1, nome: 'Pizza' }], pag: '', total: 50, timeline: [], ...extra });

describe('avisos à equipe (AVI-001)', () => {
  it('pedido novo do cardápio: quem confirma pedidos, não o garçom de salão nem o entregador', () => {
    expect(ehGarcom(paulo)).toBe(true);
    expect([paulo, camila, rafael, marcos].map(recebePedidoNovo)).toEqual([false, true, true, false]);
    const lista = pedidosNovos([pedido(1, { stage: 'aguardando', tipo: 'delivery', origem: 'cardapio', onde: 'Delivery' }), pedido(2, { stage: 'aguardando', origem: 'mesa' }), pedido(3, {})]);
    expect(lista.map((a) => a.id)).toEqual(['novo-1']);
    expect(lista[0]).toMatchObject({ fixo: true, para: '/pedidos?pedido=1' });
  });

  it('pronto: na mesa, quem lançou; no balcão e no delivery, o caixa; só o que mudou com a tela aberta', () => {
    const mesa = pedido(10, { stage: 'pronto', criadoPorId: 'paulo', mesa: 7 });
    const balcao = pedido(11, { stage: 'pronto', tipo: 'balcao', onde: 'Balcão' });
    expect(recebePronto(paulo, mesa)).toBe(true);
    expect(recebePronto(pessoa('lucas', 'atendente'), mesa)).toBe(false);
    expect(recebePronto(rafael, balcao)).toBe(true);
    expect(recebePronto(paulo, balcao)).toBe(false);
    // Pedido do QR, sem quem lançou: os garçons.
    expect(recebePronto(pessoa('lucas', 'atendente'), pedido(12, { stage: 'pronto' }))).toBe(true);

    expect(prontosNovos(null, [mesa], paulo)).toEqual([]);
    const antes = new Map<number, Order['stage']>([[10, 'preparo'], [11, 'pronto']]);
    const avisos = prontosNovos(antes, [mesa, balcao], paulo);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ tipo: 'pronto', fixo: false, para: '/mesas/7' });
  });

  it('mesa pediu a conta: uma vez por pedido de conta; a do QR não repete', () => {
    const mesas: Mesa[] = [
      { n: 3, estado: 'conta', total: 100, totalComServico: 110, pedidoId: 1046 },
      { n: 9, estado: 'conta', total: 50 },
      { n: 5, estado: 'ocupada', total: 20 },
    ];
    const avisos = contasPedidas(mesas, [9]);
    expect(avisos.map((a) => a.id)).toEqual(['conta-3-11000']);
    expect(avisos[0]).toMatchObject({ fixo: true, para: '/pedidos/1046/pagamento' });
  });

  it('contagem no título da aba', () => {
    expect(tituloComContagem('Pedidos · Dois Corações', 2)).toBe('(2) Pedidos · Dois Corações');
    expect(tituloComContagem('(2) Pedidos · Dois Corações', 0)).toBe('Pedidos · Dois Corações');
  });
});

describe('pedido lançado pelo garçom avisa o caixa (AVI-004)', () => {
  const antes = new Map<number, Order['stage']>([[1, 'preparo']]);
  it('só pedido de mesa novo, lançado por outra pessoa, para quem é do caixa; um toque, sem ficar fixo', () => {
    const depois = [
      pedido(1, {}),
      pedido(2, { criadoPorId: 'paulo', quem: 'Garçom Paulo', mesa: 2, onde: 'Mesa 2' }),
      pedido(3, { criadoPorId: 'rafael', mesa: 3 }),
      pedido(4, { tipo: 'balcao', criadoPorId: 'paulo', onde: 'Balcão' }),
      pedido(5, { stage: 'aguardando', origem: 'mesa', mesa: 5 }),
    ];
    const lista = lancadosNovos(antes, depois, rafael);
    expect(lista).toEqual([{ id: 'lancado-2', tipo: 'lancado', titulo: 'Mesa 2: pedido #2 lançado por Paulo', detalhe: '1x Pizza', para: '/mesas/2', fixo: false }]);
    expect(lancadosNovos(antes, depois, paulo)).toEqual([]);
    // Como vem do servidor: "Recebido por João".
    expect(lancadosNovos(antes, [pedido(6, { criadoPorId: 'joao', quem: 'Recebido por João', mesa: 8, onde: 'Mesa 8' })], rafael)[0]?.titulo).toBe('Mesa 8: pedido #6 lançado por João');
    expect(lancadosNovos(null, depois, rafael)).toEqual([]);
  });
});
