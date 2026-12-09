import { fotosDemo } from './fotos';
import type { CardapioService } from '../contracts/cardapio';
import { MENU, MENU_CATS, MENU_CLIENTE, MENU_COMPLEMENTOS, RESTAURANTE_TEL } from '@/mocks/cardapio';
import { mockPedidos } from './pedidos';

const PAGAMENTO = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão' } as const;
const enviados = new Map<string, { numero: number; total: number; modo: 'delivery' | 'retirada' }>();

/** Demonstração: a Luciana é sempre reconhecida e o pedido entra no quadro simulado. */
export const mockCardapio: CardapioService = {
  async getCardapio() {
    // A foto posta no cadastro da demonstração aparece no cardápio (o id da pizza leva o tamanho depois do "|").
    const produtos = MENU.map((p) => {
      const foto = fotosDemo.get(p.id.split('|')[0] ?? p.id);
      return foto ? { ...p, foto } : p;
    });
    return { produtos, categorias: MENU_CATS, cliente: MENU_CLIENTE, telefoneRestaurante: RESTAURANTE_TEL, aberto: true, ateHora: '23:30', taxaEntrega: null, complementos: MENU_COMPLEMENTOS, maisPedidos: ['calabresa', 'portuguesa', 'b1', 'mussarela', 'frango'] };
  },
  async enviarPedido(p) {
    const ja = enviados.get(p.chave);
    if (ja) return { ...ja, etapa: 'aguardando', situacao: 'Esperando o restaurante confirmar' };
    const endereco = MENU_CLIENTE.enderecos.find((e) => `${e.l1}, ${e.l2}` === p.endereco);
    const o = await mockPedidos.create({
      tipo: p.modo === 'delivery' ? 'delivery' : 'balcao',
      chamarPor: p.modo === 'retirada' ? p.nome : undefined,
      cliente: { nome: p.nome, tel: p.telefone, endereco: p.endereco, taxa: p.modo === 'delivery' ? (endereco?.taxa ?? 0) : 0 },
      itens: p.itens.map((i) => ({ q: i.q, nome: i.nome, preco: i.preco, ...(i.obs?.trim() && { obs: i.obs.trim() }) })),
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
