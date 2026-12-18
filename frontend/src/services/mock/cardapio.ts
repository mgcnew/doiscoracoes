import { DATAS, hojeSP } from '@/domain/fidelidade';
import { fotosDemo } from './fotos';
import type { CardapioService } from '../contracts/cardapio';
import { MENU, MENU_CATS, MENU_CLIENTE, MENU_COMPLEMENTOS, MENU_PROMOCOES, RESTAURANTE_TEL } from '@/mocks/cardapio';
import { mockPedidos } from './pedidos';
import { mockProdutos } from './produtos';

const PAGAMENTO = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão' } as const;
const enviados = new Map<string, { numero: number; total: number; modo: 'delivery' | 'retirada' }>();
const SITUACAO: Record<string, string> = { aguardando: 'Esperando o restaurante confirmar', preparo: 'Em preparo', pronto: 'Pronto', entrega: 'Saiu para entrega', concluido: 'Entregue', recusado: 'Não foi aceito pelo restaurante', cancelado: 'Cancelado' };
/** Demonstração: a etapa vem do quadro simulado; o pedido rende um adesivo e perde se for recusado ou cancelado (FID-004). */
function situacaoDe(r: { numero: number; total: number; modo: 'delivery' | 'retirada' }) {
  const etapa = mockPedidos.snapshot().find((o) => o.id === r.numero)?.stage ?? 'aguardando';
  const perdeu = etapa === 'recusado' || etapa === 'cancelado';
  return { ...r, etapa, situacao: SITUACAO[etapa] ?? 'Enviado', conquistas: { adesivo: perdeu ? null : { id: 'cogumelo' }, trofeus: [] } };
}

/** Demonstração: a Luciana é sempre reconhecida e o pedido entra no quadro simulado. */
export async function menuDemo(canal: 'salao' | 'cardapio'): Promise<import('@/domain/cardapio').Cardapio> {
    // A foto posta no cadastro da demonstração aparece no cardápio (o id da pizza leva o tamanho depois do "|").
    const catalogo = await mockProdutos.catalogo();
    const cadastrados = catalogo.categorias.flatMap(c => c.produtos);
    const produtos = MENU.filter(p => {
      const [id, tamanho] = p.id.split('|');
      const produto = cadastrados.find(x => x.id === id || x.nome === p.nome);
      const t = tamanho === 'broto' ? 'm' : tamanho === 'tradicional' ? 'g' : tamanho;
      const v = produto?.variacoes.find(x => x.tamanho?.id === t);
      return !produto?.foraDoDia && (!v?.canaisVenda || v.canaisVenda.includes(canal));
    }).map((p) => {
      const foto = fotosDemo.get(p.id.split('|')[0] ?? p.id);
      return foto ? { ...p, foto } : p;
    });
    return { produtos, categorias: MENU_CATS, cliente: MENU_CLIENTE, telefoneRestaurante: RESTAURANTE_TEL, aberto: true, ateHora: '23:30', taxaEntrega: null, complementos: MENU_COMPLEMENTOS, maisPedidos: ['calabresa', 'portuguesa', 'b1', 'mussarela', 'frango'], promocoes: MENU_PROMOCOES };
}

export const mockCardapio: CardapioService = {
  getCardapio: () => menuDemo('cardapio'),
  async enviarPedido(p) {
    const ja = enviados.get(p.chave);
    if (ja) return situacaoDe(ja);
    const endereco = MENU_CLIENTE.enderecos.find((e) => `${e.l1}, ${e.l2}` === p.endereco);
    const o = await mockPedidos.create({
      tipo: p.modo === 'delivery' ? 'delivery' : 'balcao',
      chamarPor: p.modo === 'retirada' ? p.nome : undefined,
      cliente: { nome: p.nome, tel: p.telefone, endereco: p.endereco, taxa: p.modo === 'delivery' ? (endereco?.taxa ?? 0) : 0 },
      itens: p.itens.map((i) => ({ q: i.q, nome: i.nome, preco: i.preco, ...(i.obs?.trim() && { obs: i.obs.trim() }) })),
      origem: 'cardapio',
      pagamento: `${PAGAMENTO[p.pagamento]} na ${p.modo === 'delivery' ? 'entrega' : 'retirada'}${p.pagamento === 'dinheiro' && p.trocoPara ? `, troco para R$ ${p.trocoPara.toFixed(2).replace('.', ',')}` : ''}`,
    });
    const r = { numero: o.id, total: o.total, modo: p.modo };
    enviados.set(p.chave, r);
    return situacaoDe(r);
  },
  async taxaEntrega() {
    return { taxa: 8 };
  },
  /** Demonstração: a Luciana já tem um álbum começado. */
  async fidelidade(chaves) {
    void chaves;
    const dia = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    return {
      nome: 'Luciana',
      selos: 7,
      adesivos: [
        { id: 'azeitona', pedido: 1055, em: dia(1) },
        { id: 'queijo', pedido: 1052, em: dia(2) },
        { id: 'forno', pedido: 1048, em: dia(6) },
        { id: 'dois-coracoes', pedido: 1041, em: dia(13) },
        { id: 'forno', pedido: 1030, em: dia(20) },
        { id: 'tomate', pedido: 1022, em: dia(27) },
        { id: 'entregador', pedido: 1011, em: dia(40) },
        { id: 'cliente', ano: 2026, pedido: 1007, em: dia(48) },
        { id: 'pimenta', pedido: 1003, em: dia(55) },
      ],
      // A semana do Natal liberada agora, para a demonstração mostrar a vaga em destaque.
      datas: DATAS.map((d) => (d.id === 'natal' ? { id: d.id, de: hojeSP(), ate: hojeSP(new Date(Date.now() + 6 * 86_400_000)) } : { id: d.id, de: '2027-06-07', ate: '2027-06-13' })),
      trofeus: [
        { id: 'primeira-fatia', progresso: 1, meta: 1, conquistado: true },
        { id: 'explorador', progresso: 3, meta: 5, conquistado: false },
        { id: 'meio-a-meio', progresso: 1, meta: 5, conquistado: false },
        { id: 'fiel', progresso: 4, meta: 4, conquistado: true },
      ],
    };
  },
  async acompanhar(chave) {
    const r = enviados.get(chave);
    if (!r) throw new Error('Pedido não encontrado');
    return situacaoDe(r);
  },
};
