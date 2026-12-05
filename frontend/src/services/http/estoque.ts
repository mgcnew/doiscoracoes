import type { EstoqueService } from '../contracts/estoque';
import type { StockCat, StockItem, StockUnit } from '@/domain/estoque';
import { api } from './client';
import { createStore } from '../mock/store';

/** Como o backend devolve (`backend/src/compras`). Quantidades em milésimos; custo em centavos. */
interface ItemApi {
  id: string;
  nome: string;
  categoria: 'bebida' | 'ingrediente' | 'embalagem' | 'limpeza' | 'outro';
  unidade: StockUnit;
  saldo: number;
  minimo: number;
  custoMedio: number;
  ultimaContagem: { em: string; por: string } | null;
  movimentos: Array<{ tipo: 'entrada_compra' | 'contagem' | 'perda' | 'ajuste' | 'venda'; quantidade: number; descricao: string; em: string; autor: string }>;
  validade: string | null;
  validadeSituacao: StockItem['validadeSituacao'];
  produtos: Array<{ id: string; nome: string; quantidade: number }>;
}

const CAT: Record<ItemApi['categoria'], StockCat> = { bebida: 'Bebida', ingrediente: 'Ingrediente', embalagem: 'Embalagem', limpeza: 'Limpeza', outro: 'Outro' };
const CAT_API = Object.fromEntries(Object.entries(CAT).map(([k, v]) => [v, k])) as Record<StockCat, ItemApi['categoria']>;
const TIPO = { entrada_compra: 'Entrada', contagem: 'Contagem', perda: 'Perda', ajuste: 'Ajuste', venda: 'Venda' } as const;
const quando = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(', ', ' ').replace(':', 'h');

export function paraStock(i: ItemApi): StockItem {
  return {
    id: i.id,
    nome: i.nome,
    cat: CAT[i.categoria],
    u: i.unidade,
    q: i.saldo / 1000,
    min: i.minimo / 1000,
    contagem: i.ultimaContagem ? `${quando(i.ultimaContagem.em)}, ${i.ultimaContagem.por}` : 'Nunca contado',
    contadoCurto: i.ultimaContagem ? quando(i.ultimaContagem.em).slice(0, 5) : 'nunca',
    // C-12: baixa na venda quando há produto do cardápio ligado a este item.
    autoBaixa: i.produtos.length > 0,
    validade: i.validade,
    validadeSituacao: i.validadeSituacao,
    produtos: i.produtos.map((p) => ({ nome: p.nome, quantidade: p.quantidade / 1000 })),
    noCardapio: null,
    custoMedio: i.custoMedio / 100,
    movs: i.movimentos.map((m) => ({ tipo: TIPO[m.tipo], onde: `${quando(m.em)}, ${m.descricao ? `${m.descricao}, ` : ''}${m.autor}`, valor: m.quantidade / 1000 })),
  };
}

const store = createStore<StockItem[]>([], { carregado: false });
let assinantes = 0;

async function recarregar(): Promise<void> {
  const { itens } = await api<{ itens: ItemApi[] }>('GET', '/estoque');
  store.set(() => itens.map(paraStock));
}

export const httpEstoque: EstoqueService = {
  carregado: () => store.carregado(),
  snapshot: () => store.get(),
  subscribe(listener) {
    const off = store.subscribe(listener);
    if (assinantes++ === 0) void recarregar().catch(() => store.marcarCarregado());
    return () => {
      off();
      assinantes--;
    };
  },
  async salvarContagem(id, contado) {
    await api('POST', `/estoque/${id}/contagens`, { contado: Math.round(contado * 1000) });
    await recarregar();
  },
  async definirDisponivel() {
    throw new Error('A disponibilidade no cardápio é ligada em Produtos e cardápio.');
  },
  async produtosSemControle() {
    return (await api<{ produtos: Array<{ id: string; nome: string; categoria: string }> }>('GET', '/estoque/do-cardapio')).produtos;
  },
  async controlarNoEstoque(produtoIds) {
    const { ligados } = await api<{ ligados: number }>('POST', '/estoque/do-cardapio', { produtos: produtoIds });
    await recarregar();
    return ligados;
  },
  async criarItem(i) {
    const item = await api<ItemApi>('POST', '/estoque', { nome: i.nome, categoria: CAT_API[i.cat], unidade: i.u, minimo: Math.round(i.min * 1000) });
    await recarregar();
    return paraStock(item);
  },
  async definirValidade(id, validade) {
    await api('PUT', `/estoque/${id}/validade`, { validade });
    await recarregar();
  },
  async registrarPerda(id, quantidade, motivo) {
    await api('POST', `/estoque/${id}/perdas`, { quantidade: Math.round(quantidade * 1000), motivo });
    await recarregar();
  },
};
