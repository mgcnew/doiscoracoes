import type { PedidosService } from '../contracts/pedidos';
import type { Order } from '@/domain/pedidos';
import { brl } from '@/lib/format';
import { HISTORY, LIVE_ORDERS, MESAS, PEDIDOS_NO_DIA, REFUSE_REASONS } from '@/mocks/pedidos';
import { DELIVERY_CLIENTE, MESAS_OCUPADAS } from '@/mocks/catalogo';
import { CATALOGO } from '@/mocks/produtos';
import { RIDERS } from '@/mocks/entregas';
import { createStore } from './store';

// Na demonstração os itens ganham um id próprio, para cancelar, trocar a observação e transferir.
let seqItem = 0;
const store = createStore<Order[]>(structuredClone(LIVE_ORDERS).map((o) => ({ ...o, itens: o.itens.map((i) => ({ ...i, itemId: `demo-${++seqItem}` })) })));
let nextId = 1053;
// Taxa de entrega de cada delivery da demonstração (o quadro só guarda o total).
const taxas = new Map<number, number>();
const taxaDe = (o: Order) => (o.tipo === 'delivery' ? (taxas.get(o.id) ?? DELIVERY_CLIENTE.taxa) : 0);

const patchOrder = (id: number, fn: (o: Order) => Order) => store.set((list) => list.map((o) => (o.id === id ? fn(o) : o)));
const comEvento = (o: Order, evento: string): Order => ({ ...o, alterado: o.stage !== 'aguardando' || o.alterado, timeline: [...o.timeline, { hora: '20h40', evento }] });
const somar = (itens: Order['itens']) => itens.reduce((t, i) => t + (i.preco ?? 0) * i.q, 0);
const ONDE = { balcao: 'Balcão', retirada: 'Retirada', delivery: 'Delivery' } as const;

export const mockPedidos: PedidosService = {
  async taxaEntrega() {
    return { tipo: 'manual', motivo: 'Na demonstração a taxa vem do cadastro da cliente' };
  },
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async update(id, patch) {
    patchOrder(id, (o) => {
      if (patch.stage === 'pronto' && o.stage === 'entrega')
        return { ...o, ...patch, entregador: undefined, entregadorId: undefined, quem: o.quem.split(', com ')[0] ?? o.quem };
      return { ...o, ...patch };
    });
  },
  async voltou(id, d) {
    patchOrder(id, (o) => ({ ...o, stage: 'pronto', tempo: 'voltou agora', entregador: undefined, entregadorId: undefined, saiuAntes: true, quem: o.quem.split(',')[0] ?? o.quem, timeline: [...o.timeline, { hora: '20h40', evento: `Voltou da rua sem entregar: ${d.motivo}` }] }));
  },
  async trocarEntregador(id, d) {
    patchOrder(id, (o) => ({ ...o, entregadorId: d.entregadorId, entregador: RIDERS.find(r => r.id === d.entregadorId)?.nome, timeline: [...o.timeline, { hora: '20h40', evento: `Entrega passou para outro entregador: ${d.motivo}` }] }));
  },
  async refuse(id, motivo) {
    patchOrder(id, (o) => ({ ...o, stage: 'recusado', timeline: [...o.timeline, { hora: '20h40', evento: `Recusado: ${motivo.toLowerCase()}` }] }));
  },
  async create(input) {
    const subtotal = input.itens.reduce((s, i) => s + i.preco * i.q, 0);
    const taxa = input.tipo === 'delivery' ? (input.cliente?.taxa ?? 0) : 0;
    const onde = input.tipo === 'mesa' ? `Mesa ${input.mesa}` : input.tipo === 'balcao' ? 'Balcão' : 'Delivery';
    const doCardapio = input.origem === 'cardapio';
    const doQr = input.origem === 'mesa';
    const quem =
      input.tipo === 'mesa'
        ? doQr
          ? 'Pelo QR da mesa'
          : 'Garçom Paulo'
        : input.tipo === 'balcao'
          ? input.chamarPor || 'Balcão'
          : `${input.cliente?.nome ?? ''}, ${doCardapio ? 'pelo cardápio digital' : 'no balcão'}`;
    const semPreparo = input.tipo === 'balcao' && input.itens.every((i) =>
      i.pesoGramas || CATALOGO.categorias.some((c) => c.produtos.some((p) => p.id === i.ref?.split('|')[0] && p.vaiCozinha === false)));
    const order: Order = {
      id: nextId++,
      stage: doCardapio || doQr ? 'aguardando' : semPreparo ? 'pronto' : 'preparo',
      ...(semPreparo && { falta: Math.round(subtotal * 100) }),
      tipo: input.tipo,
      mesa: input.mesa,
      onde,
      quem,
      cliente: input.cliente?.nome,
      tel: input.cliente?.tel,
      hora: '20h40',
      tempo: 'agora',
      minutos: 0,
      itens: input.itens.map((i) => ({ q: i.q, nome: i.nome, obs: i.obs || undefined, preco: i.preco, status: 'cozinha', ...(/coca|guaraná|cerveja|suco|refrigerante|água/i.test(i.nome) && { semCozinha: true }) })),
      ...(input.pagamentoCombinado && { pagamentoCombinado: input.pagamentoCombinado }),
      pag: input.pagamento ?? (input.pagamentoCombinado ? `A receber: ${input.pagamentoCombinado}` : input.tipo === 'mesa' ? 'Paga ao fechar a mesa' : taxa ? `A receber, taxa ${brl(taxa)}` : 'A receber'),
      total: subtotal + taxa,
      timeline: [{ hora: '20h40', evento: doQr ? 'Pedido pelo QR da mesa: esperando a equipe confirmar' : doCardapio ? 'Recebido pelo cardápio digital' : 'Pedido registrado' }],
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
  async history(data) {
    if (data && data !== new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())) return { pedidos: [], totalNoDia: 0 };
    return { pedidos: HISTORY, totalNoDia: PEDIDOS_NO_DIA };
  },
  async mesas() {
    return MESAS;
  },
  // MES-002: no protótipo, a mesa fica amarela; a pré-conta não tem impressora.
  async pedirConta(mesa) {
    const m = MESAS.find((x) => x.n === mesa);
    if (m) m.estado = 'conta';
    return null;
  },
  async motivosRecusa() {
    return REFUSE_REASONS;
  },
  async entregue(id, pagamento) {
    patchOrder(id, (o) => ({ ...o, stage: 'concluido', pag: pagamento ? 'Pago na entrega' : o.pag, timeline: [...o.timeline, { hora: '20h40', evento: 'Entregue' }] }));
  },
  async cancelar(id, motivo) {
    patchOrder(id, (o) => ({ ...o, stage: 'cancelado', timeline: [...o.timeline, { hora: '20h40', evento: `Cancelado: ${motivo}` }] }));
  },
  async cancelarItem(id, itemId, quantidade, motivo) {
    patchOrder(id, (o) => {
      const item = o.itens.find((i) => i.itemId === itemId);
      if (!item) return o;
      const itens = o.itens.map((i) => (i.itemId === itemId ? { ...i, q: i.q - quantidade } : i)).filter((i) => i.q > 0);
      const total = Math.round((o.total - (item.preco ?? 0) * quantidade) * 100) / 100;
      return comEvento({ ...o, itens, total, ...(!itens.length && { stage: 'cancelado' }) }, `Cancelado ${quantidade}x ${item.nome}: ${motivo}`);
    });
  },
  async transferirItem(id, itemId, quantidade, paraMesa) {
    const origem = store.get().find((o) => o.id === id);
    const destino = store.get().find((o) => o.mesa === paraMesa && o.stage !== 'concluido');
    const item = origem?.itens.find((i) => i.itemId === itemId);
    if (!origem || !item) return;
    if (!destino) throw new Error(`Na demonstração, só dá para levar a uma mesa com pedido aberto.`);
    await this.cancelarItem(id, itemId, quantidade, `para a mesa ${paraMesa}`);
    patchOrder(destino.id, (o) => comEvento({ ...o, itens: [...o.itens, { ...item, q: quantidade, itemId: `demo-${++seqItem}` }], total: Math.round((o.total + (item.preco ?? 0) * quantidade) * 100) / 100 }, `Veio da mesa ${origem.mesa ?? ''}: ${quantidade}x ${item.nome}`));
  },
  async acrescentar(id, itens) {
    patchOrder(id, (o) => {
      const novos = itens.map((i) => ({ q: i.q, nome: i.nome, obs: i.obs || undefined, preco: i.preco, status: 'cozinha' as const, itemId: `demo-${++seqItem}` }));
      return comEvento({ ...o, itens: [...o.itens, ...novos], total: Math.round((o.total + somar(novos)) * 100) / 100 }, `Acrescentado: ${novos.map((i) => `${i.q}x ${i.nome}`).join(', ')}`);
    });
  },
  async alterarObservacao(id, itemId, observacao) {
    patchOrder(id, (o) => {
      const item = o.itens.find((i) => i.itemId === itemId);
      const obs = observacao.trim();
      return comEvento({ ...o, itens: o.itens.map((i) => (i.itemId === itemId ? { ...i, obs: obs || undefined } : i)) }, `Observação de ${item?.nome ?? 'item'}: ${obs || 'retirada'}`);
    });
  },
  async alterarEndereco(id, endereco) {
    patchOrder(id, (o) => comEvento({ ...o, endereco }, `Endereço alterado para ${endereco} (taxa igual)`));
  },
  async trocarTipo(id, para, cliente) {
    patchOrder(id, (o) => {
      const taxaNova = para === 'delivery' ? (cliente?.taxaManual?.taxa ?? DELIVERY_CLIENTE.taxa) : 0;
      const total = Math.round((o.total - taxaDe(o) + taxaNova) * 100) / 100;
      if (para === 'delivery') taxas.set(o.id, taxaNova);
      const nome = cliente?.nome || o.cliente;
      return comEvento(
        {
          ...o,
          tipo: para === 'delivery' ? 'delivery' : 'balcao',
          canal: para,
          onde: ONDE[para],
          quem: nome ?? ONDE[para],
          cliente: nome,
          tel: cliente?.tel || o.tel,
          endereco: para === 'delivery' ? cliente?.endereco : undefined,
          entregador: undefined,
          total,
        },
        `Tipo trocado para ${ONDE[para].toLowerCase()}${para === 'delivery' ? `, entrega em ${cliente?.endereco ?? ''} com taxa de ${brl(taxaNova)}` : ''}`,
      );
    });
  },
  async alterarCliente(id, dados) {
    patchOrder(id, (o) =>
      comEvento(
        {
          ...o,
          ...(dados.nome !== undefined && { cliente: dados.nome, quem: dados.nome || o.onde }),
          ...(dados.tel !== undefined && { tel: dados.tel }),
          ...(dados.pagamentoCombinado !== undefined && { pagamentoCombinado: dados.pagamentoCombinado, pag: dados.pagamentoCombinado ? `A receber: ${dados.pagamentoCombinado}` : o.pag }),
        },
        'Dados do cliente alterados',
      ),
    );
  },
  async transferirMesa(de, para) {
    store.set((list) => list.map((o) => (o.mesa === de ? { ...o, mesa: para, onde: `Mesa ${para}` } : o)));
  },
  async entregadores() {
    return RIDERS.map(r => {
      const pedidos = store.get().filter(o => (o.entregadorId ? o.entregadorId === r.id : o.entregador === r.nome) && ['entrega','concluido'].includes(o.stage));
      return { id: r.id, nome: r.nome, naRua: pedidos.filter(o => o.stage === 'entrega').length,
        saidas: (r.periodo?.quantidadeEntregas ?? 0) + pedidos.length };
    });
  },
  async funcionariosParaConsumo() {
    return [
      { id: 'camila', nome: 'Camila' },
      { id: 'joao', nome: 'João' },
    ];
  },
  // As mesas ocupadas do "Novo pedido" (2, 3 e 7) diferem do mapa do garçom (D-14).
  async contextoNovoPedido() {
    return { mesas: MESAS.map((m) => m.n), mesasOcupadas: MESAS_OCUPADAS, clienteDelivery: DELIVERY_CLIENTE };
  },
};
