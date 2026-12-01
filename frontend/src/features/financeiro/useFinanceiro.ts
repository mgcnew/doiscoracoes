import { useSyncExternalStore } from 'react';
import { services } from '@/services';

export function useFinanceiro() {
  return useSyncExternalStore(services.financeiro.subscribe, services.financeiro.snapshot);
}
