import type { CardapioService } from '../contracts/cardapio';
import type { Cardapio, MenuProduct } from '@/domain/cardapio';
import type { Catalogo } from '@/domain/produtos';
import { api } from './client';

export interface CardapioApi {
  catalogo: Catalogo;
  horario: { aberto: boolean; turno: { ate: string } | null; motivo: string | null };
  taxaEntrega: number;
  telefone: string;
  proximasDatas: Array<{ data: string; motivo: string; turnos: string[] }>;
}
export interface AcompanhamentoApi {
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
          id: v.tamanho ? `${p.id}|${v.tamanho.id}` : p.id,
          cat: cat.id,
          nome: v.tamanho ? `Pizza ${v.tamanho.nome.toLowerCase()} ${p.nome.toLowerCase()}` : p.nome,
          desc: p.descricao ?? '',
          preco: v.preco / 100,
          ...(v.preco < v.base && { old: v.base / 100, tag: v.promocao?.nome ?? 'Promoção' }),
          ...(!p.disponivel && { off: 'Indisponível agora' }),
          ...(p.foto && { foto: p.foto }),
        });
      }
    }
  }
  return lista;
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
        itens: p.itens.map((i) => {
          const [produtoId, tamanhoId] = i.id.split('|');
          return { quantidade: i.q, sabores: [produtoId], tamanhoId: tamanhoId || null };
        }),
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
  async acompanhar(chave) {
    return paraAcompanhamento(await api<AcompanhamentoApi>('GET', `/publico/pedidos/${encodeURIComponent(chave)}`, undefined, null));
  },
};
