import type { Acompanhamento, Cardapio, PedidoCardapio } from '@/domain/cardapio';

/**
 * Cardápio digital do cliente (link público, sem login, FIN-034). Com a API, o pedido entra
 * aguardando a confirmação da equipe (C-05); fora do horário, é recusado sem consumir número.
 */
export interface CardapioService {
  getCardapio(): Promise<Cardapio>;
  enviarPedido(p: PedidoCardapio): Promise<Acompanhamento>;
  /** Etapa do pedido pela chave que o aparelho do cliente gerou. */
  acompanhar(chave: string): Promise<Acompanhamento>;
}
