import type { Acompanhamento, Cardapio, PedidoCardapio } from '@/domain/cardapio';

/**
 * Cardápio digital do cliente (link público, sem login, FIN-034). Com a API, o pedido entra
 * aguardando a confirmação da equipe (C-05); fora do horário, é recusado sem consumir número.
 */
export interface CardapioService {
  getCardapio(): Promise<Cardapio>;
  enviarPedido(p: PedidoCardapio): Promise<Acompanhamento>;
  /** EST-02: taxa pelo endereço digitado (reais), ou fora da área. */
  taxaEntrega(endereco: string, cidade?: string): Promise<{ taxa: number } | { foraDaArea: true } | { foraDaCidade: true }>;
  /** Etapa do pedido pela chave que o aparelho do cliente gerou. */
  acompanhar(chave: string): Promise<Acompanhamento>;
}
