import type { PedidosService } from '../contracts/pedidos';
import type { CatalogoService } from '../contracts/catalogo';
import type { Catalogo as CatalogoPlano, CatalogCat, CatalogProduct } from '@/domain/catalogo';
import type { Catalogo } from '@/domain/produtos';
import type { HistoryEntry, Mesa, Order, OrderType } from '@/domain/pedidos';
import { brlCentavos } from '@/lib/format';
import { api } from './client';
import { createStore } from '../mock/store';

/** Pedido como o backend devolve (`backend/src/pedidos`). Valores em centavos. */
interface PedidoApi {
  id: string;
  numero: number;
  canal: 'salao' | 'balcao' | 'retirada' | 'delivery';
  origem: 'equipe' | 'cardapio';
  etapa: Order['stage'];
  mesa: number | null;
  clienteNome: string | null;
  clienteTelefone: string | null;
  taxaEntrega: number;
  total: number;
  entregador: { id: string; nome: string } | null;
  criadoPor: string | null;
  motivoRecusa: string | null;
  criadoEm: string;
  preparoEm: string | null;
  prontoEm: string | null;
  saiuEm: string | null;
  itens: Array<{ quantidade: number; descricao: string; unitario: number; desconto: number; observacao: string | null; total: number }>;
  eventos: Array<{ em: string; evento: string; autor: string | null }>;
}

const hora = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)).replace(':', 'h');
const minutosDesde = (iso: string | null) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)) : 0);
const ha = (iso: string | null) => {
  const m = minutosDesde(iso);
  return m === 0 ? 'agora' : `há ${m} min`;
};

const TIPO: Record<PedidoApi['canal'], OrderType> = { salao: 'mesa', balcao: 'balcao', retirada: 'balcao', delivery: 'delivery' };

/** Traduz para o formato que o Quadro, a Cozinha e as Mesas já usam. */
export function paraOrder(p: PedidoApi): Order {
  const onde = p.canal === 'salao' ? `Mesa ${p.mesa}` : p.canal === 'balcao' ? 'Balcão' : p.canal === 'retirada' ? 'Retirada' : 'Delivery';
  const quem =
    p.canal === 'salao'
      ? `Recebido por ${p.criadoPor ?? 'equipe'}`
      : p.canal === 'delivery'
        ? `${p.clienteNome ?? ''}${p.entregador ? `, com ${p.entregador.nome}` : p.origem === 'cardapio' ? ', pelo cardápio digital' : ''}`
        : (p.clienteNome ?? onde);
  const tempo =
    p.etapa === 'pronto' ? `pronto ${ha(p.prontoEm)}` : p.etapa === 'entrega' && p.saiuEm ? `saiu ${hora(p.saiuEm)}` : ha(p.etapa === 'aguardando' ? p.criadoEm : p.preparoEm);
  return {
    id: p.numero,
    stage: p.etapa,
    tipo: TIPO[p.canal],
    onde,
    ...(p.mesa != null && { mesa: p.mesa }),
    quem,
    ...(p.clienteNome && { cliente: p.clienteNome }),
    ...(p.clienteTelefone && { tel: p.clienteTelefone }),
    hora: hora(p.criadoEm),
    tempo,
    minutos: minutosDesde(p.preparoEm),
    itens: p.itens.map((i) => ({
      q: i.quantidade,
      nome: i.descricao,
      ...(i.observacao && { obs: i.observacao }),
      preco: (i.unitario - i.desconto) / 100,
      status: p.etapa === 'concluido' ? 'servido' : 'cozinha',
    })),
    // Pagamento é da etapa 7.
    pag: p.canal === 'salao' ? 'Paga ao fechar a mesa' : p.taxaEntrega ? `A receber, taxa ${brlCentavos(p.taxaEntrega)}` : 'A receber',
    total: p.total / 100,
    ...(p.entregador && { entregador: p.entregador.nome, entregadorId: p.entregador.id }),
    timeline: p.eventos.map((e) => ({ hora: hora(e.em), evento: e.autor ? `${e.evento} (${e.autor})` : e.evento })),
  };
}

// Cache dos pedidos em andamento, relido a cada poucos segundos enquanto alguém assina.
const store = createStore<Order[]>([]);
const uuidDoNumero = new Map<number, string>();
const ultimaMesa = new Map<number, number>();
let timer: ReturnType<typeof setInterval> | null = null;
let assinantes = 0;

async function recarregar(): Promise<void> {
  try {
    const { pedidos } = await api<{ pedidos: PedidoApi[] }>('GET', '/pedidos/andamento');
    for (const p of pedidos) {
      uuidDoNumero.set(p.numero, p.id);
      if (p.mesa != null) ultimaMesa.set(p.numero, p.mesa);
    }
    store.set(() => pedidos.map(paraOrder));
  } catch {
    // Sem conexão: mantém o que já está na tela até a próxima leitura.
  }
}

const uuid = (numero: number) => {
  const id = uuidDoNumero.get(numero);
  if (!id) throw new Error(`Pedido #${numero} não encontrado. Recarregue a página.`);
  return id;
};

/** "produtoId|tamanhoId" (ou só "produtoId" no item de preço único) → item do pedido no backend. */
function itemApi(ref: string | undefined, q: number, obs?: string) {
  if (!ref) throw new Error('Item sem produto do catálogo');
  const [produtoId, tamanhoId] = ref.split('|');
  return { quantidade: q, sabores: [produtoId], tamanhoId: tamanhoId || null, observacao: obs || null };
}

export const httpPedidos: PedidosService = {
  snapshot: () => store.get(),
  subscribe(listener) {
    const off = store.subscribe(listener);
    if (assinantes++ === 0) {
      void recarregar();
      timer = setInterval(() => void recarregar(), 5_000);
    }
    return () => {
      off();
      if (--assinantes === 0 && timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  },
  async update(id, patch) {
    if (!patch.stage) return;
    await api('POST', `/pedidos/${uuid(id)}/etapa`, { para: patch.stage, entregadorId: patch.entregadorId ?? null });
    await recarregar();
  },
  async refuse(id, motivo) {
    await api('POST', `/pedidos/${uuid(id)}/recusar`, { motivo });
    await recarregar();
  },
  async create(input) {
    const canal = input.tipo === 'mesa' ? 'salao' : input.tipo;
    const p = await api<PedidoApi>('POST', '/pedidos', {
      canal,
      mesa: input.tipo === 'mesa' ? input.mesa : null,
      clienteNome: input.tipo === 'balcao' ? input.chamarPor || null : (input.cliente?.nome ?? null),
      clienteTelefone: input.cliente?.tel || null,
      endereco: input.cliente?.endereco || null,
      taxaEntregaCentavos: input.tipo === 'delivery' ? Math.round((input.cliente?.taxa ?? 0) * 100) : null,
      itens: input.itens.map((i) => itemApi(i.ref, i.q, i.obs)),
    });
    await recarregar();
    return paraOrder(p);
  },
  // D-10: acrescentar na mesa é um pedido novo na mesma comanda, nunca reabre o anterior.
  async addItems(id, itens) {
    const mesa = ultimaMesa.get(id);
    if (!mesa) throw new Error('Só pedidos de mesa recebem itens novos');
    await api('POST', '/pedidos', { canal: 'salao', mesa, itens: itens.map((i) => itemApi(i.ref, i.q, i.obs)) });
    await recarregar();
  },
  async pay() {
    throw new Error('Receber pagamento chega na etapa 7.');
  },
  async history() {
    const { pedidos } = await api<{ pedidos: PedidoApi[] }>('GET', '/pedidos/historico');
    const lista: HistoryEntry[] = pedidos
      .slice()
      .reverse()
      .map((p) => {
        const o = paraOrder(p);
        return {
          id: o.id,
          hora: o.hora,
          tipo: o.tipo,
          onde: o.onde,
          quem: p.etapa === 'recusado' ? `Recusado: ${p.motivoRecusa ?? ''}` : o.quem,
          pag: p.etapa === 'recusado' ? '—' : o.pag,
          total: o.total,
          situacao: p.etapa === 'recusado' ? 'recusado' : 'concluido',
          itens: p.itens.map((i) => ({ descricao: `${i.quantidade}x ${i.descricao}`, valor: brlCentavos(i.total) })),
          timeline: o.timeline,
        };
      });
    return { pedidos: lista, totalNoDia: lista.length };
  },
  async mesas() {
    const { mesas } = await api<{ mesas: Array<{ mesa: number; comandaId: string | null; total: number; pedidos: number[] }> }>('GET', '/mesas');
    return mesas.map<Mesa>((m) => (m.comandaId ? { n: m.mesa, estado: 'ocupada', total: m.total / 100, ...(m.pedidos[0] && { pedidoId: m.pedidos[0] }) } : { n: m.mesa, estado: 'livre' }));
  },
  async motivosRecusa() {
    return (await api<{ motivos: string[] }>('GET', '/pedidos/motivos-recusa')).motivos;
  },
  async entregadores() {
    const { entregadores } = await api<{ entregadores: Array<{ id: string; nome: string; apelido: string | null }> }>('GET', '/entregadores');
    return entregadores.map((e) => ({ id: e.id, nome: e.apelido ?? e.nome }));
  },
  async contextoNovoPedido() {
    const mesas = await this.mesas();
    return {
      mesasOcupadas: mesas.filter((m) => m.estado !== 'livre').map((m) => m.n),
      clienteDelivery: { iniciais: '', nome: '', tel: '', endereco: '', taxa: 0 },
    };
  },
};

/**
 * Adaptador da etapa 6a: o catálogo único em forma de lista simples, como o Novo pedido e
 * as Mesas já desenham (uma linha por pizza e tamanho). Meio a meio e bordas na tela: 6b.
 */
export function catalogoPlano(c: Catalogo): CatalogoPlano {
  const produtos: CatalogProduct[] = [];
  for (const cat of c.categorias) {
    for (const p of cat.produtos) {
      for (const v of p.variacoes) {
        const grupo: CatalogCat = v.tamanho ? (/m[eé]dia/i.test(v.tamanho.nome) ? 'M' : 'G') : /bebida/i.test(cat.nome) ? 'B' : 'R';
        produtos.push({
          id: v.tamanho ? `${p.id}|${v.tamanho.id}` : p.id,
          cat: grupo,
          nome: v.tamanho ? `Pizza ${v.tamanho.nome === 'Média' ? 'M' : v.tamanho.nome === 'Grande' ? 'G' : v.tamanho.nome} ${p.nome.toLowerCase()}` : p.nome,
          preco: v.preco / 100,
          flag: p.disponivel ? '' : 'indisp',
        });
      }
    }
  }
  return {
    produtos,
    categorias: [
      { id: 'G', label: 'Pizzas grandes' },
      { id: 'M', label: 'Pizzas médias' },
      { id: 'B', label: 'Bebidas' },
      { id: 'R', label: 'Refeições' },
    ],
  };
}

export const httpCatalogo: CatalogoService = {
  async getCatalogo() {
    return catalogoPlano(await api<Catalogo>('GET', '/catalogo?canal=salao'));
  },
};
