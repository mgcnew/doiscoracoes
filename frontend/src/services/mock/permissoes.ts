import type { PermissoesService, PermissoesState } from '../contracts/permissoes';
import { PERM_DEFAULTS, PERM_GROUPS, PERM_PROFILES, PERM_USERS } from '@/mocks/permissoes';
import { createStore } from './store';

const store = createStore<PermissoesState>({ usuarios: PERM_USERS, grupos: PERM_GROUPS, perfis: PERM_PROFILES, salvas: structuredClone(PERM_DEFAULTS) });

export const mockPermissoes: PermissoesService = {
  snapshot: () => store.get(),
  subscribe: (l) => store.subscribe(l),
  async salvar(perfil, perms) {
    store.set((s) => ({ ...s, salvas: { ...s.salvas, [perfil]: { ...perms } } }));
  },
};
