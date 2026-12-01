import { useSyncExternalStore } from 'react';
import { services } from '@/services';
import type { Order } from '@/domain/pedidos';

/** Pedidos atuais, atualizados quando qualquer tela altera um pedido. */
export function useOrders(): Order[] {
  return useSyncExternalStore(services.pedidos.subscribe, services.pedidos.snapshot);
}
