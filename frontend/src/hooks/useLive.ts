import { useSyncExternalStore } from 'react';

/** Serviço com estado atual síncrono e assinatura (pedidos, caixa, produtos…). */
export interface LiveSource<T> {
  snapshot(): T;
  subscribe(listener: () => void): () => void;
}

/** Estado atual de um serviço, atualizado quando qualquer tela o altera. */
export function useLive<T>(source: LiveSource<T>): T {
  return useSyncExternalStore(source.subscribe, source.snapshot);
}
