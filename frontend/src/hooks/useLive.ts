import { useSyncExternalStore } from 'react';

/** Serviço com estado atual síncrono e assinatura (pedidos, caixa, produtos…). */
export interface LiveSource<T> {
  snapshot(): T;
  subscribe(listener: () => void): () => void;
  /** Com o servidor: já chegou a primeira carga? Sem isto, considera carregado (demonstração). */
  carregado?(): boolean;
}

/** Estado atual de um serviço, atualizado quando qualquer tela o altera. */
export function useLive<T>(source: LiveSource<T>): T {
  return useSyncExternalStore(source.subscribe, source.snapshot);
}

/** true enquanto a primeira carga do serviço não chegou: a tela mostra o esqueleto. */
export function useCarregando(source: Pick<LiveSource<unknown>, 'subscribe' | 'carregado'>): boolean {
  return !useSyncExternalStore(source.subscribe, () => source.carregado?.() ?? true);
}
