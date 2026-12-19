/** Pedidos: tipos e regras puras (etapas do quadro, totais, filtros). */
import type { ButtonVariant, Tone } from '@/components/ui';
import { combina } from '@/lib/busca';
import { brlCentavos } from '@/lib/format';

export type OrderStage = 'aguardando' | 'preparo' | 'pronto' | 'entrega' | 'concluido' | 'recusado' | 'cancelado';
export type OrderType = 'mesa' | 'balcao' | 'delivery';

export interface OrderItem {
  q: number;
  nome: string;
  obs?: string;
  /** Preço unitário, quando conhecido. */
  preco?: number;
  /** Situação do item no salão (garçom). */
  status?: 'cozinha' | 'servido';
  /** Item do catálogo de onde veio (`CatalogProduct.id`); com a API, o preço é refeito no servidor. */
  ref?: string;
  /** Com a API: id do item no pedido e unidades já canceladas (C-Q03). */
  itemId?: string;
  cancelados?: number;
  /** Comida por peso: gramas pesadas (o prato não vai para a cozinha). */
  pesoGramas?: number;
  /** PED-005: produto que não vai para a cozinha (bebidas). */
  semCozinha?: boolean;
}

/** O que aparece na tela da cozinha: nem prato pesado, nem o que não vai para a cozinha (PED-005). */
export const vaiParaCozinha = (i: Pick<OrderItem, 'pesoGramas' | 'semCozinha'>) => !i.pesoGramas && !i.semCozinha;

export interface TimelineEvent {
  hora: string;
  evento: string;
}

export interface Order {
  id: number;
  stage: OrderStage;
  tipo: OrderType;
  /** "Mesa 7", "Balcão", "Delivery". */
  onde: string;
  mesa?: number;
  quem: string;
  cliente?: string;
  tel?: string;
  hora: string;
  tempo: string;
  /** Minutos desde que entrou em preparo (tela da cozinha). */
  minutos?: number;
  itens: OrderItem[];
  /** Linhas da conta quando diferem dos itens (ex.: borda cobrada à parte). */
  conta?: Array<{ descricao: string; valor: number; status?: OrderItem['status'] }>;
  pag: string;
  total: number;
  /** PED-003: quanto falta receber no balcão e na retirada, em centavos (com a API). */
  falta?: number;
  /** ENT-003: o delivery já saiu uma vez e voltou sem entregar. */
  saiuAntes?: boolean;
  /** Taxa calculada da entrega, em centavos: o que o entregador recebe e a sugestão para a viagem perdida. */
  taxaCalculada?: number;
  entregador?: string;
  /** Com a API: quem leva o delivery (C-07), escolhido ao despachar. */
  entregadorId?: string;
  /** FIN-038: alterado depois de pronto ou despachado. */
  alterado?: boolean;
  timeline: TimelineEvent[];
  /** Canal do pedido: retirada aparece no quadro como balcão, mas é para levar (PED-002). */
  canal?: CanalPedido;
  endereco?: string;
  /** Forma combinada de pagamento (ex.: "Dinheiro na entrega, troco para 100,00"). */
  pagamentoCombinado?: string;
  /** AVI-001: de onde veio (equipe, cardápio digital ou QR da mesa) e quem lançou. */
  origem?: 'equipe' | 'cardapio' | 'mesa';
  criadoPorId?: string;
}

export type CanalPedido = 'salao' | 'balcao' | 'retirada' | 'delivery';

/** Pedido já encerrado no dia (tela "Histórico de pedidos"). */
export interface HistoryEntry {
  cliente?: string;
  tel?: string;
  id: number;
  hora: string;
  tipo: Order['tipo'];
  onde: string;
  quem: string;
  pag: string;
  total: number;
  situacao: 'concluido' | 'recusado' | 'cancelado' | 'mesa_aberta';
  itens: Array<{ descricao: string; valor: string }>;
  timeline: Array<{ hora: string; evento: string }>;
}

export const LIVE_STAGES: Array<{ id: OrderStage; title: string; tone: Tone; empty: string }> = [
  { id: 'aguardando', title: 'Aguardando confirmação', tone: 'warning', empty: 'Nenhum pedido para confirmar.' },
  { id: 'preparo', title: 'Em preparo', tone: 'info', empty: 'A cozinha está livre.' },
  { id: 'pronto', title: 'Pronto', tone: 'success', empty: 'Nada esperando retirada.' },
  { id: 'entrega', title: 'Em entrega', tone: 'neutral', empty: 'Nenhuma entrega na rua.' },
];

export const isLive = (o: Order) => LIVE_STAGES.some((s) => s.id === o.stage);

export type TypeFilter = 'todos' | OrderType;

export const matchesType = (o: Order, f: TypeFilter) => f === 'todos' || o.tipo === f;

export function matchesSearch(o: Order, q: string): boolean {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return [String(o.id), o.onde, o.quem, o.cliente ?? '', o.tel ?? ''].some((v) => combina(v, t));
}

export interface NextStep {
  label: string;
  /** O que acontece ao tocar, na dica do botão. */
  dica: string;
  /** A cor da etapa para onde o botão leva (a mesma bolinha das colunas); concluir e receber, o vinho da casa. */
  variante: ButtonVariant;
  patch: Partial<Order>;
  message: string;
  /** Em vez de mudar a etapa, leva a esta tela (ex.: receber antes de retirar). */
  irPara?: string;
  /** Em vez de mudar a etapa direto, pergunta antes (o delivery entregue: como o cliente pagou). */
  perguntar?: 'entregue';
  /** INT-005 (c): no PDV da loja, em vez de receber, imprime a conta; o cliente paga no caixa. */
  imprimirConta?: boolean;
}

/**
 * Ação do cartão no quadro: qual é a próxima etapa do pedido. No PDV da loja (INT-005 c), o que
 * envolve dinheiro fica com o caixa: balcão e retirada imprimem a conta, e o "Entregue" não aparece.
 */
export function nextStep(o: Order, entregadorPadrao?: string, pdv = false): NextStep | null {
  const n = '#' + o.id;
  switch (o.stage) {
    case 'aguardando':
      return { label: 'Enviar à cozinha', dica: 'Confirma o pedido e manda a comanda para a cozinha', variante: 'info', patch: { stage: 'preparo', tempo: 'agora', minutos: 0 }, message: `Pedido ${n} confirmado e enviado para a cozinha.` };
    case 'preparo':
      return { label: 'Marcar como pronto', dica: 'A cozinha terminou: o pedido passa para Pronto', variante: 'success', patch: { stage: 'pronto', tempo: 'pronto agora' }, message: `Pedido ${n} marcado como pronto.` };
    case 'pronto':
      if (o.tipo === 'delivery') {
        if (!entregadorPadrao) return {
          label: 'Escolher entregador', dica: 'Veja quem está na rua e escolha quem leva este pedido',
          variante: 'dark', patch: { stage: 'entrega' }, message: '',
        };
        const nome = o.quem.split(',')[0] ?? o.quem;
        return {
          label: `Enviar com ${entregadorPadrao}`,
          dica: `O pedido sai para entrega com ${entregadorPadrao}`,
          variante: 'dark',
          patch: { stage: 'entrega', tempo: 'saiu agora', quem: `${nome}, com ${entregadorPadrao}`, entregador: entregadorPadrao },
          message: `Pedido ${n} saiu para entrega com ${entregadorPadrao}.`,
        };
      }
      if (o.tipo === 'mesa') return { label: 'Servido na mesa', dica: 'O pedido foi servido e sai do quadro', variante: 'primary', patch: { stage: 'concluido' }, message: `Pedido ${n} concluído.` };
      // PED-003: com valor em aberto, primeiro receber; o servidor também recusa.
      if ((o.falta ?? 0) > 0 && pdv)
        return { label: 'Imprimir a conta', dica: `Falta receber ${brlCentavos(o.falta ?? 0)}: o cliente paga no caixa e depois sai como retirado`, variante: 'primary', patch: {}, message: '', imprimirConta: true };
      if ((o.falta ?? 0) > 0) return { label: 'Receber pagamento', dica: `Falta receber ${brlCentavos(o.falta ?? 0)}: só sai como retirado depois de pago`, variante: 'primary', patch: {}, message: '', irPara: `/pedidos/${o.id}/pagamento` };
      return { label: 'Retirado pelo cliente', dica: 'O cliente retirou e o pedido sai do quadro', variante: 'primary', patch: { stage: 'concluido' }, message: `Pedido ${n} retirado e concluído.` };
    case 'entrega':
      // FIN-048: o entregador voltou; quem está no quadro registra como o cliente pagou e conclui.
      if (o.tipo !== 'delivery' || pdv) return null;
      return { label: 'Entregue', dica: 'O entregador voltou: diga como o cliente pagou e o pedido é concluído', variante: 'primary', patch: {}, message: '', perguntar: 'entregue' };
    default:
      return null;
  }
}

export const TYPE_TAG: Record<OrderType, string> = {
  delivery: 'bg-wine-50 text-wine',
  mesa: 'bg-info-bg text-info-ink',
  balcao: 'bg-chip text-body',
};

export function contaLinhas(o: Order): Array<{ descricao: string; valor: number; status?: OrderItem['status'] }> {
  if (o.conta) return o.conta;
  return o.itens.map((i) => ({ descricao: `${i.q}x ${i.nome}`, valor: (i.preco ?? 0) * i.q, status: i.status }));
}

/** Padrão do atraso na cozinha; o valor de verdade vem das Configurações (Salão e cozinha). */
export const COZINHA_ATRASO_MIN = 12;
/** Pedido em preparo há `limite` minutos ou mais fica destacado na cozinha. */
export const isLate = (o: Order, limite = COZINHA_ATRASO_MIN) => (o.minutos ?? 0) >= limite;

/** Mesa do salão. `total` e `pedidoId` vêm do design quando a mesa não tem pedido no quadro. */
/** MES-003: como a mesa é desenhada no mapa. */
export interface FormatoMesa {
  formato: 'redonda' | 'quadrada' | 'retangular';
  lugares: 2 | 4 | 6 | 8;
}
export const FORMATO_PADRAO: FormatoMesa = { formato: 'quadrada', lugares: 4 };

export interface Mesa {
  n: number;
  estado: 'livre' | 'ocupada' | 'conta';
  /** MES-003: o desenho (sem ele, quadrada de 4 lugares). */
  formato?: FormatoMesa['formato'];
  lugares?: FormatoMesa['lugares'];
  /** ISO: quando a conta da mesa abriu. */
  abertaEm?: string | null;
  /** O cliente chamou o garçom pelo QR. */
  garcom?: boolean;
  /** Total dos itens. */
  total?: number;
  /** MES-002 (b): o total com a taxa de serviço, como a conta cobra. */
  totalComServico?: number;
  /** Pedidos da mesa prontos para servir. */
  prontos?: number;
  pedidoId?: number;
}

/** Cliente escolhido para um pedido de delivery. */
export interface ClienteDelivery {
  iniciais: string;
  nome: string;
  tel: string;
  endereco: string;
  taxa: number;
}
