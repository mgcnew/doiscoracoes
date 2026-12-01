/**
 * Estado em memória para as implementações simuladas, com assinatura
 * para que várias telas vejam a mesma alteração (ex.: pedido criado aparece
 * no quadro e na cozinha). Tudo se perde ao recarregar a página.
 */
export interface Store<T> {
  get(): T;
  set(updater: (prev: T) => T): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(updater) {
      state = updater(state);
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
