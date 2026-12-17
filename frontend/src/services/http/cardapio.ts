import { opcao, referencia } from '@/domain/produtos';
import type { CardapioService } from '../contracts/cardapio';
import type { Cardapio, ComplementoCardapio, ConquistasDoPedido, MenuProduct, PromocaoDoCardapio } from '@/domain/cardapio';
import { nomeComNumero, type Catalogo } from '@/domain/produtos';
import { api } from './client';
import { SEM_FIDELIDADE, type Fidelidade } from '@/domain/fidelidade';

export interface CardapioApi {
  catalogo: Catalogo;
  /** CAR-004: ids dos produtos mais pedidos. */
  maisPedidos?: string[];
  promocoes?: PromocaoDoCardapio[];
  horario: { aberto: boolean; turno: { ate: string } | null; motivo: string | null };
  taxaEntrega: number;
  telefone: string;
  proximasDatas: Array<{ data: string; motivo: string; turnos: string[] }>;
}
export interface AcompanhamentoApi {
  conquistas?: ConquistasDoPedido | null;
  numero: number;
  etapa: string;
  situacao: string;
  total: number;
  modo: 'delivery' | 'retirada';
  entregador?: { nome: string; foto: string | null } | null;
}

/** Pizza por tamanho e item de preço único viram linhas do cardápio, como no simulado. */
export function produtos(c: Catalogo): MenuProduct[] {
  const lista: MenuProduct[] = [];
  for (const cat of c.categorias) {
    for (const p of cat.produtos) {
      for (const v of p.variacoes) {
        lista.push({
          id: referencia(p, v),
          cat: cat.id,
          // CAR-006: "19 · Calabresa" no cartão, no carrinho e na busca.
          nome: nomeComNumero(p),
          ...(v.sabor && { sabor: v.sabor }),
          ...(opcao(v) && { grupo: p.id, tamanho: opcao(v), tamanhoId: v.tamanho?.id }),
          ...(opcao(v) && p.tipo !== 'pizza' && { semMeioAMeio: true as const }),
          desc: p.descricao ?? '',
          preco: v.preco / 100,
          ...(v.preco < v.base && { old: v.base / 100, tag: v.promocao?.nome ?? 'Promoção' }),
          ...((!p.disponivel || v.disponivel === false) && { off: 'Indisponível agora' }),
          // CAR-005: do outro turno, aparece no fim e sem pedir ("Só à noite, a partir das 18h").
          ...(p.foraDoTurno && { hour: p.foraDoTurno }),
          ...(p.foto && { foto: p.foto }),
        });
      }
    }
  }
  return lista;
}

/** CAR-003: bordas e adicionais ligados, em reais. */
export const complementos = (c: Catalogo): ComplementoCardapio[] =>
  (c.complementos ?? []).filter((x) => x.disponivel).map((x) => ({ id: x.id, tipo: x.tipo, nome: x.nome, padrao: !!x.padrao, categorias: x.categorias, precos: x.precos.map((p) => ({ tamanhoId: p.tamanhoId, preco: p.centavos / 100 })) }));

/** Item do carrinho no formato do servidor: sabores, tamanho, bordas e adicionais, observação. */
export function itemParaApi(i: { id: string; segundo?: string; complementos?: string[]; obs?: string; q: number }) {
  const [produtoId, tamanhoId, variacaoId] = i.id.split('|');
  const segundo = i.segundo?.split('|')[0];
  return { quantidade: i.q, sabores: segundo ? [produtoId, segundo] : [produtoId], tamanhoId: tamanhoId || null, ...(variacaoId && { variacaoId }), complementos: i.complementos ?? [], observacao: i.obs?.trim() || null };
}

/** C-Q16.1: "25/12, Natal: fechado". */
export const textoDasDatas = (datas: CardapioApi['proximasDatas']) =>
  datas.map((d) => `${d.data.slice(8, 10)}/${d.data.slice(5, 7)}, ${d.motivo}: ${d.turnos.length ? `só ${d.turnos.join(' e ').toLowerCase()}` : 'fechado'}`);

export const paraAcompanhamento = (a: AcompanhamentoApi) => ({ ...a, total: a.total / 100 });

export const httpCardapio: CardapioService = {
  async getCardapio(): Promise<Cardapio> {
    const r = await api<CardapioApi>('GET', '/publico/cardapio?canal=delivery', undefined, null);
    return {
      produtos: produtos(r.catalogo),
      categorias: r.catalogo.categorias.filter((c) => c.produtos.length).map((c) => ({ id: c.id, label: c.nome })),
      // FIN-034: o cardápio público não reconhece ninguém pelo telefone.
      cliente: { nome: '', telefone: '', enderecos: [] },
      telefoneRestaurante: r.telefone,
      aberto: r.horario.aberto,
      ateHora: r.horario.turno?.ate ?? null,
      taxaEntrega: r.taxaEntrega / 100,
      avisos: textoDasDatas(r.proximasDatas),
      complementos: complementos(r.catalogo),
      maisPedidos: r.maisPedidos ?? [],
      promocoes: r.promocoes ?? [],
    };
  },
  async enviarPedido(p) {
    const r = await api<AcompanhamentoApi>(
      'POST',
      '/publico/pedidos',
      {
        chave: p.chave,
        modo: p.modo,
        nome: p.nome,
        telefone: p.telefone,
        endereco: p.modo === 'delivery' ? p.endereco : null,
        cidade: p.modo === 'delivery' ? p.cidade || null : null,
        enderecoRotulo: p.modo === 'delivery' ? p.enderecoRotulo || null : null,
        pagamento: p.pagamento,
        trocoPara: p.trocoPara ? Math.round(p.trocoPara * 100) : null,
        whatsapp: p.whatsapp,
        itens: p.itens.map(itemParaApi),
      },
      null,
    );
    return paraAcompanhamento(r);
  },
  async taxaEntrega(endereco, cidade) {
    const q = new URLSearchParams({ endereco, ...(cidade && { cidade }) });
    const r = await api<{ taxa: number } | { foraDaArea: true } | { foraDaCidade: true }>('GET', `/publico/taxa?${q.toString()}`, undefined, null);
    return 'taxa' in r ? { taxa: r.taxa / 100 } : r;
  },
  async fidelidade(chaves) {
    if (!chaves.length) return SEM_FIDELIDADE;
    const r = await api<Fidelidade | { nome: null }>('POST', '/publico/fidelidade', { chaves: chaves.slice(0, 30) }, null);
    return 'selos' in r ? r : SEM_FIDELIDADE;
  },
  async acompanhar(chave) {
    return paraAcompanhamento(await api<AcompanhamentoApi>('GET', `/publico/pedidos/${encodeURIComponent(chave)}`, undefined, null));
  },
};
