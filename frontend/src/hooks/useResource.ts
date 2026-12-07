import { useCallback, useEffect, useState } from 'react';

export type Resource<T> =
  | { status: 'loading'; data: undefined; error: undefined; reload: () => void }
  | { status: 'error'; data: undefined; error: Error; reload: () => void }
  | { status: 'ready'; data: T; error: undefined; reload: () => void };

/**
 * Carrega dados de um serviço e expõe carregando/erro/pronto.
 * `load` deve ser estável (definido fora do componente ou com useCallback).
 * `reload` com dados na tela busca de novo sem voltar ao "carregando" (a tela não pisca);
 * só depois de um erro ele volta ao "carregando".
 */
export function useResource<T>(load: () => Promise<T>): Resource<T> {
  const [state, setState] = useState<{ status: 'loading' | 'error' | 'ready'; data?: T; error?: Error }>({ status: 'loading' });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    load().then(
      (data) => alive && setState({ status: 'ready', data }),
      (error: unknown) => alive && setState({ status: 'error', error: error instanceof Error ? error : new Error(String(error)) }),
    );
    return () => {
      alive = false;
    };
  }, [load, nonce]);

  const reload = useCallback(() => {
    setState((s) => (s.status === 'ready' ? s : { status: 'loading' }));
    setNonce((n) => n + 1);
  }, []);

  if (state.status === 'ready') return { status: 'ready', data: state.data as T, error: undefined, reload };
  if (state.status === 'error') return { status: 'error', data: undefined, error: state.error ?? new Error('Erro'), reload };
  return { status: 'loading', data: undefined, error: undefined, reload };
}
