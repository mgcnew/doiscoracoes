import type { CardapioService } from '../contracts/cardapio';
import { MENU, MENU_CATS, MENU_CLIENTE, RESTAURANTE_TEL } from '@/mocks/cardapio';
import { mockPedidos } from './pedidos';

const PAGAMENTO = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão' } as const;
const enviados = new Map<string, { numero: number; total: number; modo: 'delivery' | 'retirada' }>();

/** Demonstração: a Luciana é sempre reconhecida e o pedido entra no quadro simulado. */
export const mockCardapio: CardapioService = {
  async getCardapio() {
    return { produtos: MENU, categorias: MENU_CATS, cliente: MENU_CLIENTE, telefoneRestaurante: RESTAURANTE_TEL, aberto: true, ateHora: '23:30', taxaEntrega: null };
  },
  async enviarPedido(p) {
    const ja = enviados.get(p.chave);
    if (ja) return { ...ja, etapa: 'aguardando', situacao: 'Esperando o restaurante confirmar' };
    const endereco = MENU_CLIENTE.enderecos.find((e) => `${e.l1}, ${e.l2}` === p.endereco);
    const o = await mockPedidos.create({
      tipo: p.modo === 'delivery' ? 'delivery' : 'balcao',
      chamarPor: p.modo === 'retirada' ? p.nome : undefined,
      cliente: { nome: p.nome, tel: p.telefone, endereco: p.endereco, taxa: p.modo === 'delivery' ? (endereco?.taxa ?? 0) : 0 },
      itens: p.itens.map((i) => ({ q: i.q, nome: i.nome, preco: i.preco })),
      imprimirComanda: false,
      origem: 'cardapio',
      pagamento: `${PAGAMENTO[p.pagamento]} na ${p.modo === 'delivery' ? 'entrega' : 'retirada'}${p.pagamento === 'dinheiro' && p.trocoPara ? `, troco para R$ ${p.trocoPara.toFixed(2).replace('.', ',')}` : ''}`,
    });
    const r = { numero: o.id, total: o.total, modo: p.modo };
    enviados.set(p.chave, r);
    return { ...r, etapa: 'aguardando', situacao: 'Esperando o restaurante confirmar' };
  },
  async taxaEntrega() {
    return { taxa: 8 };
  },
  async acompanhar(chave) {
    const r = enviados.get(chave);
    if (!r) throw new Error('Pedido não encontrado');
    return { ...r, etapa: 'aguardando', situacao: 'Esperando o restaurante confirmar' };
  },
};
