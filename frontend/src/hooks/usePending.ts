import { useCallback } from 'react';
import { useToast } from '@/components/ui';

/**
 * Para ações que existem no design mas dependem do backend (ou ainda não têm
 * fluxo definido): avisa com honestidade em vez de simular sucesso.
 */
export function usePending() {
  const toast = useToast();
  return useCallback(
    (what: string) => toast.show({ message: `${what}: ainda não disponível no protótipo. Depende do backend.`, actionLabel: 'Ok' }),
    [toast],
  );
}
