import type { Cardapio } from '@/domain/cardapio';

/**
 * Cardápio digital do cliente (link público). O pedido feito por ele entra
 * por `pedidos.create` com origem "cardapio".
 */
export interface CardapioService {
  getCardapio(): Promise<Cardapio>;
}
