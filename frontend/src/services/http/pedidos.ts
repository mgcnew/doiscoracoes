import type { PedidosService } from '../contracts/pedidos';
import type { CatalogoService } from '../contracts/catalogo';
import { catalogoPlano } from '@/domain/catalogo';
import { comNumeros, type Catalogo, type ItemMontado } from '@/domain/produtos';
import type { HistoryEntry, Mesa, Order, OrderType } from '@/domain/pedidos';
import { brlCentavos } from '@/lib/format';
import type { Comanda } from '@/domain/impressao';
import { api, tokenStore } from './client';
import { createStore } from '../mock/store';

/** Pedido como o backend devolve (`backend/src/pedidos`). Valores em centavos. */
interface PedidoApi {
  id: string;
  numero: number;
  canal: 'salao' | 'balcao' | 'retirada' | 'delivery';
  origem: 'equipe' | 'cardapio' | 'mesa';
  etapa: Order['stage'];
  mesa: number | null;
  clienteNome: string | null;
  clienteTelefone: string | null;
  endereco?: string | null;
  taxaEntrega: number;
  taxaCalculada: number;
  total: number;
  /** Já pago no pedido avulso, ou na comanda inteira quando é de mesa. */
  pago: number;
  /** FIN-005: deixado no fiado do pedido avulso. */
  fiado: number;
  /** FIN-035: pagamento escolhido no cardápio (intenção). */
  pagamentoIntencao?: string | null;
  entregador: { id: string; nome: string } | null;
  criadoPor: string | null;
  criadoPorId?: string | null;
  motivoRecusa: string | null;
  motivoCancelamento: string | null;
  criadoEm: string;
  preparoEm: string | null;
  prontoEm: string | null;
  saiuEm: string | null;
  itens: Array<{ id: string; quantidade: number; quantidadeCancelada: number; descricao: string; unitario: number; desconto: number; observacao: string | null; total: number; pesoGramas?: number | null; vaiCozinha?: boolean }>;
  alteradoEm: string | null;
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

function situacaoDoPagamento(p: PedidoApi): string {
  if (p.canal === 'salao') return p.pago > 0 ? `${brlCentavos(p.pago)} já pagos na mesa` : 'Paga ao fechar a mesa';
  if (p.pago >= p.total && p.total > 0) return 'Pago';
  if (p.fiado > 0 && p.pago + p.fiado >= p.total) return p.pago > 0 ? `Pago ${brlCentavos(p.pago)}, resto no fiado` : 'No fiado';
  if (p.pago > 0) return `Pago ${brlCentavos(p.pago)}, falta ${brlCentavos(p.total - p.pago)}`;
  if (p.pagamentoIntencao) return `A receber: ${p.pagamentoIntencao.charAt(0).toLowerCase()}${p.pagamentoIntencao.slice(1)}`;
  return p.taxaEntrega ? `A receber, taxa ${brlCentavos(p.taxaEntrega)}` : 'A receber';
}

/** Taxa à mão (rota sem cálculo ou fora da área, FIN-040): em centavos, com o motivo. */
const taxaApi = (t?: { taxa: number; motivo: string }) => (t ? { taxaEntregaCentavos: Math.round(t.taxa * 100), taxaEntregaMotivo: t.motivo } : {});

/** Traduz para o formato que o Quadro, a Cozinha e as Mesas já usam. */
export function paraOrder(p: PedidoApi): Order {
  const onde = p.canal === 'salao' ? `Mesa ${p.mesa}` : p.canal === 'balcao' ? 'Balcão' : p.canal === 'retirada' ? 'Retirada' : 'Delivery';
  const quem =
    p.canal === 'salao'
      ? p.origem === 'mesa'
        ? 'Pelo QR da mesa'
        : `Recebido por ${p.criadoPor ?? 'equipe'}`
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
    // Só as unidades ativas; as canceladas ficam no histórico do pedido.
    itens: p.itens
      .filter((i) => i.quantidade > i.quantidadeCancelada)
      .map((i) => ({
        q: i.quantidade - i.quantidadeCancelada,
        nome: i.descricao,
        ...(i.observacao && { obs: i.observacao }),
        preco: (i.unitario - i.desconto) / 100,
        status: p.etapa === 'concluido' ? 'servido' : 'cozinha',
        itemId: i.id,
        cancelados: i.quantidadeCancelada,
        ...(i.pesoGramas && { pesoGramas: i.pesoGramas }),
        ...(i.vaiCozinha === false && { semCozinha: true }),
      })),
    origem: p.origem,
    ...(p.criadoPorId && { criadoPorId: p.criadoPorId }),
    ...(p.alteradoEm && { alterado: true }),
    pag: situacaoDoPagamento(p),
    total: p.total / 100,
    // PED-003: balcão e retirada só saem como retirados quitados; no delivery, o que o entregador recebe (FIN-048).
    ...(p.canal !== 'salao' && { falta: Math.max(0, p.total - p.pago - p.fiado) }),
    ...(p.entregador && { entregador: p.entregador.nome, entregadorId: p.entregador.id }),
    timeline: p.eventos.map((e) => ({ hora: hora(e.em), evento: e.autor ? `${e.evento} (${e.autor})` : e.evento })),
    canal: p.canal,
    ...(p.canal === 'delivery' && { taxaCalculada: p.taxaCalculada, saiuAntes: p.etapa === 'pronto' && !!p.saiuEm }),
    ...(p.endereco && { endereco: p.endereco }),
    ...(p.pagamentoIntencao && { pagamentoCombinado: p.pagamentoIntencao }),
  };
}

// Cache dos pedidos em andamento. Enquanto alguém assina, fica ouvindo os avisos ao vivo do
// servidor (D-08) e relê a cada 30 s, para o caso de a conexão cair sem avisar.
const store = createStore<Order[]>([], { carregado: false });
const uuidDoNumero = new Map<number, string>();
const ultimaMesa = new Map<number, number>();
let timer: ReturnType<typeof setInterval> | null = null;
let aoVivo: AbortController | null = null;
let assinantes = 0;

/**
 * Avisos em rajada (no pico chegam vários de uma vez): junta os que vêm em 250 ms numa carga só e
 * nunca roda duas cargas ao mesmo tempo; o que chegar durante uma carga pede mais uma no fim.
 */
let agendada: ReturnType<typeof setTimeout> | null = null;
let emCurso = false;
let deNovo = false;
function agendarRecarga(): void {
  if (agendada) return;
  agendada = setTimeout(() => {
    agendada = null;
    if (emCurso) {
      deNovo = true;
      return;
    }
    emCurso = true;
    void recarregar().finally(() => {
      emCurso = false;
      if (deNovo) {
        deNovo = false;
        agendarRecarga();
      }
    });
  }, 250);
}

/** Lê o fluxo `/eventos/pedidos` com fetch (o EventSource não manda o cabeçalho da sessão). */
async function ouvirAvisos(sinal: AbortSignal): Promise<void> {
  while (!sinal.aborted) {
    try {
      const token = tokenStore.get();
      const res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/eventos/pedidos`, { headers: token ? { authorization: `Bearer ${token}` } : {}, signal: sinal });
      if (!res.ok || !res.body) throw new Error(String(res.status));
      const leitor = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) break;
        if (value.includes('event: pedidos')) agendarRecarga();
      }
    } catch {
      if (sinal.aborted) return;
    }
    // Caiu: tenta de novo em alguns segundos.
    await new Promise((r) => setTimeout(r, 3_000));
  }
}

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
    store.marcarCarregado();
  }
}

const uuid = (numero: number) => {
  const id = uuidDoNumero.get(numero);
  if (!id) throw new Error(`Pedido #${numero} não encontrado. Recarregue a página.`);
  return id;
};

/**
 * Item do pedido no backend: o item montado (meio a meio, bordas, desconto) ou a linha simples
 * "produtoId|tamanhoId" (só "produtoId" no item de preço único).
 */
function itemApi(ref: string | undefined, q: number, obs?: string, montado?: ItemMontado, pesoGramas?: number) {
  if (montado) return { quantidade: q, ...montado, observacao: obs || null };
  if (!ref) throw new Error('Item sem produto do catálogo');
  const [produtoId, tamanhoId, variacaoId] = ref.split('|');
  return { quantidade: q, sabores: [produtoId], tamanhoId: tamanhoId || null, ...(variacaoId && { variacaoId }), observacao: obs || null, ...(pesoGramas && { pesoGramas }) };
}

export const httpPedidos: PedidosService = {
  async taxaEntrega(endereco, cidade) {
    const q = new URLSearchParams({ endereco, ...(cidade && { cidade }) });
    const r = await api<{ tipo: 'rota'; metros: number; taxa: number } | { tipo: 'fora_da_area'; metros: number } | { tipo: 'fora_da_cidade'; cidade: string } | { tipo: 'manual'; motivo: string }>(
      'GET',
      `/entregas/taxa?${q.toString()}`,
    );
    if (r.tipo === 'rota') return { tipo: 'rota', taxa: r.taxa / 100, km: r.metros / 1000 };
    if (r.tipo === 'fora_da_area') return { tipo: 'fora_da_area', km: r.metros / 1000 };
    return r;
  },
  carregado: () => store.carregado(),
  snapshot: () => store.get(),
  subscribe(listener) {
    const off = store.subscribe(listener);
    if (assinantes++ === 0) {
      void recarregar();
      timer = setInterval(() => void recarregar(), 30_000);
      aoVivo = new AbortController();
      void ouvirAvisos(aoVivo.signal);
    }
    return () => {
      off();
      if (--assinantes === 0) {
        if (timer) clearInterval(timer);
        aoVivo?.abort();
        timer = null;
        aoVivo = null;
      }
    };
  },
  async update(id, patch, opcoes) {
    if (!patch.stage) return;
    await api('POST', `/pedidos/${uuid(id)}/etapa`, { para: patch.stage, entregadorId: patch.entregadorId ?? null, novaTaxa: opcoes?.novaTaxa || null, ...(opcoes?.cupomAqui && { cupomAqui: true }) });
    await recarregar();
  },
  async voltou(id, d) {
    await api('POST', `/entregas/pedidos/${uuid(id)}/voltou`, d);
    await recarregar();
  },
  async trocarEntregador(id, d) {
    await api('POST', `/entregas/pedidos/${uuid(id)}/entregador`, d);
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
      destinoComanda: input.destinoComanda,
      mesa: input.tipo === 'mesa' ? input.mesa : null,
      clienteNome: input.tipo === 'balcao' ? input.chamarPor || null : (input.cliente?.nome ?? null),
      consumoFuncionarioId: input.tipo === 'balcao' ? (input.consumoFuncionarioId ?? null) : null,
      clienteTelefone: input.cliente?.tel || null,
      endereco: input.cliente?.endereco || null,
      enderecoCidade: input.tipo === 'delivery' ? input.cliente?.cidade || null : null,
      enderecoRotulo: input.tipo === 'delivery' ? input.cliente?.rotulo || null : null,
      taxaEntregaCentavos: input.tipo === 'delivery' ? Math.round((input.cliente?.taxa ?? 0) * 100) : null,
      taxaEntregaMotivo: input.tipo === 'delivery' ? input.cliente?.motivoTaxa || null : null,
      descontoEntrega: input.tipo === 'delivery' && input.cliente?.descontoEntrega ? { valor: Math.round(input.cliente.descontoEntrega.valor * 100), motivo: input.cliente.descontoEntrega.motivo } : null,
      pagamentoCombinado: input.tipo === 'delivery' ? input.pagamentoCombinado || null : null,
      itens: input.itens.map((i) => itemApi(i.ref, i.q, i.obs, i.item, i.pesoGramas)),
      ...(input.liberarBloqueio && { liberarBloqueio: { motivo: input.liberarBloqueio } }),
    });
    await recarregar();
    return paraOrder(p);
  },
  // D-10: acrescentar na mesa é um pedido novo na mesma comanda, nunca reabre o anterior.
  async addItems(id, itens) {
    const mesa = ultimaMesa.get(id);
    if (!mesa) throw new Error('Só pedidos de mesa recebem itens novos');
    await api('POST', '/pedidos', { canal: 'salao', mesa, itens: itens.map((i) => itemApi(i.ref, i.q, i.obs, undefined, i.pesoGramas)) });
    await recarregar();
  },
  async history(data) {
    const { pedidos, totalNoDia } = await api<{ pedidos: PedidoApi[]; totalNoDia?: number }>('GET', '/pedidos/historico' + (data ? '?data=' + encodeURIComponent(data) : ''));
    // Para reabrir um concluído pelo histórico (PED-002 d), o número precisa achar o pedido.
    for (const p of pedidos) uuidDoNumero.set(p.numero, p.id);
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
          cliente: p.clienteNome ?? '',
          tel: p.clienteTelefone ?? '',
          quem: p.etapa === 'recusado' ? `Recusado: ${p.motivoRecusa ?? ''}` : p.etapa === 'cancelado' ? `Cancelado: ${p.motivoCancelamento ?? ''}` : o.quem,
          pag: p.etapa === 'recusado' || p.etapa === 'cancelado' ? '—' : o.pag,
          total: o.total,
          situacao: p.etapa === 'recusado' ? 'recusado' : p.etapa === 'cancelado' ? 'cancelado' : 'concluido',
          itens: p.itens.map((i) => ({ descricao: `${i.quantidade}x ${i.descricao}`, valor: brlCentavos(i.total) })),
          timeline: o.timeline,
        };
      });
    return { pedidos: lista, totalNoDia: totalNoDia ?? lista.length };
  },
  async mesas() {
    const { mesas } = await api<{
      mesas: Array<{ mesa: number; comandaId: string | null; total: number; totalComServico?: number; contaPedida?: boolean; prontos?: number; pedidos: number[]; formato?: Mesa['formato']; lugares?: Mesa['lugares']; abertaEm?: string | null; garcom?: boolean }>;
    }>('GET', '/mesas');
    // MES-003: o desenho e os sinais da mesa vêm em todas, livres ou não.
    const desenho = (m: (typeof mesas)[number]) => ({ formato: m.formato, lugares: m.lugares, abertaEm: m.abertaEm ?? null, garcom: !!m.garcom });
    return mesas.map<Mesa>((m) =>
      m.comandaId
        ? {
            ...desenho(m),
            n: m.mesa,
            estado: m.contaPedida ? 'conta' : 'ocupada',
            total: m.total / 100,
            totalComServico: (m.totalComServico ?? m.total) / 100,
            ...(m.prontos && { prontos: m.prontos }),
            ...(m.pedidos[0] && { pedidoId: m.pedidos[0] }),
          }
        : { ...desenho(m), n: m.mesa, estado: 'livre' },
    );
  },
  async pedirConta(mesa, opcoes) {
    const r = await api<{ preConta: Comanda } | undefined>('POST', `/mesas/${mesa}/pediu-conta`, opcoes?.imprimirAqui ? { imprimirAqui: true } : undefined);
    await recarregar();
    return r?.preConta ?? null;
  },
  async motivosRecusa() {
    return (await api<{ motivos: string[] }>('GET', '/pedidos/motivos-recusa')).motivos;
  },
  async entregue(id, pagamento) {
    await api('POST', `/entregas/pedidos/${uuid(id)}/concluir`, { pagamento });
    await recarregar();
  },
  async cancelar(id, motivo) {
    await api('POST', `/pedidos/${uuid(id)}/cancelar`, { motivo });
    await recarregar();
  },
  async cancelarItem(id, itemId, quantidade, motivo) {
    await api('POST', `/pedidos/${uuid(id)}/itens/${itemId}/cancelar`, { quantidade, motivo });
    await recarregar();
  },
  async transferirMesa(de, para, motivo) {
    await api('POST', `/mesas/${de}/transferir`, { paraMesa: para, motivo });
    await recarregar();
  },
  async transferirItem(id, itemId, quantidade, paraMesa) {
    await api('POST', `/pedidos/${uuid(id)}/itens/${itemId}/transferir`, { quantidade, paraMesa });
    await recarregar();
  },
  async acrescentar(id, itens) {
    await api('POST', `/pedidos/${uuid(id)}/itens`, { itens: itens.map((i) => itemApi(i.ref, i.q, i.obs, i.item, i.pesoGramas)) });
    await recarregar();
  },
  async alterarObservacao(id, itemId, observacao) {
    await api('PUT', `/pedidos/${uuid(id)}/itens/${itemId}/observacao`, { observacao: observacao.trim() || null });
    await recarregar();
  },
  async alterarEndereco(id, endereco, taxaManual, cidade) {
    await api('PUT', `/pedidos/${uuid(id)}/endereco`, { endereco, cidade: cidade ?? null, ...taxaApi(taxaManual) });
    await recarregar();
  },
  async trocarTipo(id, para, cliente) {
    await api('PUT', `/pedidos/${uuid(id)}/canal`, {
      canal: para,
      ...(cliente && { clienteNome: cliente.nome, clienteTelefone: cliente.tel || null, endereco: cliente.endereco, enderecoCidade: cliente.cidade ?? null, ...taxaApi(cliente.taxaManual) }),
    });
    await recarregar();
  },
  async alterarCliente(id, dados) {
    await api('PUT', `/pedidos/${uuid(id)}/cliente`, {
      ...(dados.nome !== undefined && { clienteNome: dados.nome.trim() || null }),
      ...(dados.tel !== undefined && { clienteTelefone: dados.tel.trim() || null }),
      ...(dados.pagamentoCombinado !== undefined && { pagamentoCombinado: dados.pagamentoCombinado.trim() || null }),
    });
    await recarregar();
  },
  async entregadores() {
    const { entregadores } = await api<{ entregadores: Array<{ naRua: number; saidas: number; id: string; nome: string; apelido: string | null; foto?: string | null }> }>('GET', '/entregadores');
    return entregadores.map((e) => ({ naRua: e.naRua ?? 0, saidas: e.saidas ?? 0, id: e.id, nome: e.apelido ?? e.nome, foto: e.foto ?? null }));
  },
  async funcionariosParaConsumo() {
    return (await api<{ funcionarios: Array<{ id: string; nome: string }> }>('GET', '/consumo/funcionarios')).funcionarios;
  },
  async contextoNovoPedido() {
    const mesas = await this.mesas();
    return {
      mesas: mesas.map((m) => m.n),
      mesasOcupadas: mesas.filter((m) => m.estado !== 'livre').map((m) => m.n),
      clienteDelivery: { iniciais: '', nome: '', tel: '', endereco: '', taxa: 0 },
    };
  },
};

export const httpCatalogo: CatalogoService = {
  async getCatalogo() {
    const [c, h] = await Promise.all([api<Catalogo>('GET', '/catalogo?canal=salao'), api<{ agora: { turno: { id: string } | null } }>('GET', '/configuracoes/horarios').catch(() => null)]);
    const turno = h?.agora.turno?.id;
    return catalogoPlano(comNumeros(c), turno === 'almoco' || turno === 'noite' ? turno : null);
  },
  completo: () => api<Catalogo>('GET', '/catalogo?canal=salao').then(comNumeros),
  async preco(canal, item) {
    const r = await api<{ unitario: number; descricao: string }>('POST', '/catalogo/preco', { canal, sabores: item.sabores, tamanhoId: item.tamanhoId, complementos: item.complementos });
    return { unitario: r.unitario, descricao: r.descricao };
  },
};
