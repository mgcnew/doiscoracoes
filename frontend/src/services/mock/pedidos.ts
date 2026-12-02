import type { PedidosService } from '../contracts/pedidos';
import type { Order } from '@/domain/pedidos';
import { PAY_LABEL } from '@/domain/pagamento';
import { brl } from '@/lib/format';
import { HISTORY, LIVE_ORDERS, MESAS, PEDIDOS_NO_DIA, REFUSE_REASONS } from '@/mocks/pedidos';
import { DELIVERY_CLIENTE, MESAS_OCUPADAS } from '@/mocks/catalogo';
import { RIDERS } from '@/mocks/entregas';
import { createStore } from './store';

const store = createStore<Order[]>(structuredClone(LIVE_ORDERS));
let nextId = 1053;

const patchOrder = (id: number, fn: (o: Order) => Order) => store.set((list) => list.map((o) => (o.id === id ? fn(o) : o)));

export const mockPedidos: PedidosService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async update(id, patch) {
    patchOrder(id, (o) => ({ ...o, ...patch }));
  },
  async refuse(id, motivo) {
    patchOrder(id, (o) => ({ ...o, stage: 'recusado', timeline: [...o.timeline, { hora: '20h40', evento: `Recusado: ${motivo.toLowerCase()}` }] }));
  },
  async create(input) {
    const subtotal = input.itens.reduce((s, i) => s + i.preco * i.q, 0);
    const taxa = input.tipo === 'delivery' ? (input.cliente?.taxa ?? 0) : 0;
    const onde = input.tipo === 'mesa' ? `Mesa ${input.mesa}` : input.tipo === 'balcao' ? 'Balcão' : 'Delivery';
    const doCardapio = input.origem === 'cardapio';
    const quem =
      input.tipo === 'mesa'
        ? 'Garçom Paulo'
        : input.tipo === 'balcao'
          ? input.chamarPor || 'Balcão'
          : `${input.cliente?.nome ?? ''}, ${doCardapio ? 'pelo cardápio digital' : 'no balcão'}`;
    const order: Order = {
      id: nextId++,
      stage: doCardapio ? 'aguardando' : 'preparo',
      tipo: input.tipo,
      mesa: input.mesa,
      onde,
      quem,
      cliente: input.cliente?.nome,
      tel: input.cliente?.tel,
      hora: '20h40',
      tempo: 'agora',
      minutos: 0,
      itens: input.itens.map((i) => ({ q: i.q, nome: i.nome, obs: i.obs || undefined, preco: i.preco, status: 'cozinha' })),
      pag: input.pagamento ?? (input.tipo === 'mesa' ? 'Paga ao fechar a mesa' : taxa ? `A receber, taxa ${brl(taxa)}` : 'A receber'),
      total: subtotal + taxa,
      timeline: [{ hora: '20h40', evento: doCardapio ? 'Recebido pelo cardápio digital' : input.imprimirComanda ? 'Enviado para preparo, comanda impressa' : 'Enviado para preparo' }],
    };
    store.set((list) => [order, ...list]);
    return order;
  },
  async addItems(id, itens) {
    patchOrder(id, (o) => {
      const add = itens.reduce((s, i) => s + (i.preco ?? 0) * i.q, 0);
      const conta = o.conta ? [...o.conta, ...itens.map((i) => ({ descricao: `${i.q}x ${i.nome}`, valor: (i.preco ?? 0) * i.q, status: i.status }))] : undefined;
      return { ...o, stage: o.stage === 'concluido' ? 'preparo' : o.stage, itens: [...o.itens, ...itens], conta, total: Math.round((o.total + add) * 100) / 100 };
    });
  },
  async pay(id, pagamentos) {
    const desc = pagamentos.map((p) => `${PAY_LABEL[p.metodo]} ${brl(p.valor)}`).join(', ');
    patchOrder(id, (o) => ({ ...o, stage: 'concluido', pag: desc, timeline: [...o.timeline, { hora: '20h40', evento: `Pago: ${desc}` }] }));
  },
  async history() {
    return { pedidos: HISTORY, totalNoDia: PEDIDOS_NO_DIA };
  },
  async mesas() {
    return MESAS;
  },
  async motivosRecusa() {
    return REFUSE_REASONS;
  },
  async cancelar(id, motivo) {
    patchOrder(id, (o) => ({ ...o, stage: 'cancelado', timeline: [...o.timeline, { hora: '20h40', evento: `Cancelado: ${motivo}` }] }));
  },
  async cancelarItem() {
    throw new Error('Na demonstração, os itens não são cancelados um a um.');
  },
  async transferirMesa(de, para) {
    store.set((list) => list.map((o) => (o.mesa === de ? { ...o, mesa: para, onde: `Mesa ${para}` } : o)));
  },
  async entregadores() {
    return RIDERS.map((r) => ({ id: r.id, nome: r.nome }));
  },
  // As mesas ocupadas do "Novo pedido" (2, 3 e 7) diferem do mapa do garçom (D-14).
  async contextoNovoPedido() {
    return { mesasOcupadas: MESAS_OCUPADAS, clienteDelivery: DELIVERY_CLIENTE };
  },
};
