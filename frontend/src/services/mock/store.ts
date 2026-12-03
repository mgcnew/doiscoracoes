/**
 * Estado em memória para as implementações simuladas, com assinatura
 * para que várias telas vejam a mesma alteração (ex.: pedido criado aparece
 * no quadro e na cozinha). Tudo se perde ao recarregar a página.
 */
export interface Store<T> {
  get(): T;
  set(updater: (prev: T) => T): void;
  subscribe(listener: () => void): () => void;
  /** Já chegou a primeira carga? Enquanto não, a tela mostra o esqueleto, não "nada cadastrado". */
  carregado(): boolean;
  /** Para quando a primeira carga falha: a tela sai do esqueleto (e mostra o que tiver). */
  marcarCarregado(): void;
}

/** `carregado: false` para os serviços que buscam no servidor; o primeiro `set` marca como carregado. */
export function createStore<T>(initial: T, { carregado: inicial = true } = {}): Store<T> {
  let state = initial;
  let pronto = inicial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(updater) {
      state = updater(state);
      pronto = true;
      listeners.forEach((l) => l());
    },
    carregado: () => pronto,
    marcarCarregado() {
      if (pronto) return;
      pronto = true;
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
