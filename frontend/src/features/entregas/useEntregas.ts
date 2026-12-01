import { useSyncExternalStore } from 'react';
import { services } from '@/services';

export function useEntregas() {
  return useSyncExternalStore(services.entregas.subscribe, services.entregas.snapshot);
}
