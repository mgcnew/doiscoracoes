import type { PayMethod } from '@/domain/pagamento';
import type { CanalPedido, ClienteDelivery, HistoryEntry, Mesa, Order, OrderItem, OrderType } from '@/domain/pedidos';
import type { ItemMontado } from '@/domain/produtos';
import type { PreviaTaxa } from '@/domain/endereco';
import type { Comanda } from '@/domain/impressao';

export interface HistoricoDia {
  pedidos: HistoryEntry[];
  /** Total de pedidos do dia, inclusive os que não aparecem na lista. */
  totalNoDia: number;
}

/** O que a tela "Novo pedido" precisa saber antes de montar a comanda. */
export interface ContextoNovoPedido {
  /** Todas as mesas do salão, pelo número configurado (Configurações → Salão). */
  mesas: number[];
  mesasOcupadas: number[];
  /** No protótipo, o cliente do delivery é fixo (Luciana). */
  clienteDelivery: ClienteDelivery;
}

export interface NewOrderInput {
  tipo: OrderType;
  mesa?: number;
  chamarPor?: string;
  /** C-Q14: balcão que o funcionário leva; vira débito dele, sem taxa de serviço. */
  consumoFuncionarioId?: string;
  cliente?: { nome: string; tel: string; endereco: string; /** CLI-004: cidade do endereço em campos. */ cidade?: string; /** CLI-005: nome do endereço novo. */ rotulo?: string; taxa: number; motivoTaxa?: string; /** C-Q04: frete grátis ou desconto na taxa, com motivo (CLI-001: quem dá desconto). */ descontoEntrega?: { valor: number; motivo: string } };
  itens: Array<Required<Pick<OrderItem, 'q' | 'nome' | 'preco'>> & { obs?: string; ref?: string; item?: ItemMontado; pesoGramas?: number }>;
  destinoComanda?: 'caixa' | 'local' | 'nenhum';
  /** CLI-003: um proprietário libera só este pedido de cliente bloqueado, com o motivo. */
  liberarBloqueio?: string;
  /** Pedidos do cardápio digital e do QR da mesa (MES-001) entram aguardando confirmação. */
  origem?: 'salao' | 'cardapio' | 'mesa';
  pagamento?: string;
  /** PED-004: como o cliente vai pagar o delivery (ex.: "Dinheiro na entrega, troco para 100,00"). */
  pagamentoCombinado?: string;
}

/**
 * Pedidos de salão, balcão e delivery. Com a API (`http/pedidos.ts`), o estado vem do
 * servidor e é relido a cada poucos segundos; tempo real de verdade (SSE) na etapa 6b.
 * Erros chegam como Error com a mensagem para a tela.
 */
export interface PedidosService {
  /** Lista síncrona do estado atual (para useSyncExternalStore). */
  snapshot(): Order[];
  /** Com o servidor: já chegou a primeira carga? (a tela mostra o esqueleto até lá) */
  carregado?(): boolean;
  subscribe(listener: () => void): () => void;
  /**
   * `opcoes.novaTaxa` (ENT-003): ao sair de novo depois de uma tentativa, a taxa cobrada de novo do cliente, em centavos.
   * `opcoes.cupomAqui` (INT-005): despachado pelo PDV da loja, o cupom não vai para a fila da Celark (sai no aparelho).
   */
  update(id: number, patch: Partial<Order>, opcoes?: { novaTaxa?: number; cupomAqui?: boolean }): Promise<void>;
  /** ENT-003: voltou sem entregar; `pagarAoEntregador` em centavos entra no acerto dele. */
  voltou(id: number, d: { motivo: string; pagarAoEntregador: number }): Promise<void>;
  /** ENT-003: outro entregador assume na rua; `pagarAoAnterior` em centavos para o primeiro. */
  trocarEntregador(id: number, d: { entregadorId: string; motivo: string; pagarAoAnterior: number }): Promise<void>;
  refuse(id: number, motivo: string): Promise<void>;
  create(input: NewOrderInput): Promise<Order>;
  addItems(id: number, itens: OrderItem[]): Promise<void>;
  history(): Promise<HistoricoDia>;
  /** Mapa do salão (tela do garçom). */
  mesas(): Promise<Mesa[]>;
  /**
   * MES-002: o garçom marca que a mesa pediu a conta; a pré-conta sai na Celark do caixa. Com
   * `imprimirAqui` (INT-005, PDV da loja), não vai para a Celark e volta para imprimir no aparelho.
   */
  pedirConta(mesa: number, opcoes?: { imprimirAqui?: boolean }): Promise<Comanda | null>;
  motivosRecusa(): Promise<string[]>;
  /** FIN-048: o delivery voltou entregue; o que faltava, com como o cliente pagou (null se já estava pago). */
  entregue(id: number, pagamento: { chave: string; meio: PayMethod } | null): Promise<void>;
  /** FIN-001: cancelar o pedido inteiro, com motivo. */
  cancelar(id: number, motivo: string): Promise<void>;
  /** C-Q03: cancelar unidades de um item, com motivo. */
  cancelarItem(id: number, itemId: string, quantidade: number, motivo: string): Promise<void>;
  /** D-10: os clientes mudaram de mesa; a comanda vai junto. */
  transferirMesa(de: number, para: number, motivo: string): Promise<void>;
  /** D-10, PED-002 (e): leva unidades de um item para outra mesa. */
  transferirItem(id: number, itemId: string, quantidade: number, paraMesa: number): Promise<void>;
  /** PED-002 (b): itens novos num pedido de balcão, retirada ou delivery (na mesa, use addItems). */
  acrescentar(id: number, itens: NewOrderInput['itens']): Promise<void>;
  /** PED-002 (b): troca a observação de um item; a cozinha recebe a alteração impressa. */
  alterarObservacao(id: number, itemId: string, observacao: string): Promise<void>;
  /** FIN-039: endereço novo do delivery; a taxa é refeita pela rota (em reais quando à mão). */
  alterarEndereco(id: number, endereco: string, taxaManual?: { taxa: number; motivo: string }, cidade?: string): Promise<void>;
  /** PED-002 (a): balcão, retirada e delivery trocam entre si até sair para entrega. */
  trocarTipo(id: number, para: Exclude<CanalPedido, 'salao'>, cliente?: { nome: string; tel: string; endereco: string; cidade?: string; taxaManual?: { taxa: number; motivo: string } }): Promise<void>;
  /** PED-002 (c): nome, telefone e pagamento combinado. */
  alterarCliente(id: number, dados: { nome?: string; tel?: string; pagamentoCombinado?: string }): Promise<void>;
  /** Entregadores ativos, para escolher quem leva o delivery (C-07). */
  entregadores(): Promise<Array<{ naRua: number; saidas: number; id: string; nome: string; foto?: string | null }>>;
  /** C-Q14: quem pode ter consumo lançado (para quem dá desconto em pedido). */
  funcionariosParaConsumo(): Promise<Array<{ id: string; nome: string }>>;
  contextoNovoPedido(): Promise<ContextoNovoPedido>;
  /** EST-02: prévia da taxa pela rota; sem cálculo, diz por quê (FIN-040). Taxa em reais. */
  taxaEntrega(endereco: string, cidade?: string): Promise<PreviaTaxa>;
}
