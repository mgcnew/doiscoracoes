import type { PermGroup, PermMatrix, PermProfile, PermUser } from '@/domain/permissoes';

export interface PermissoesState {
  usuarios: PermUser[];
  grupos: PermGroup[];
  perfis: Array<{ id: PermProfile; label: string }>;
  /** Permissões salvas de cada perfil. */
  salvas: PermMatrix;
}

/**
 * Usuários e permissões. Salvar aqui não muda o acesso real: o menu segue a
 * matriz da Arquitetura. A autorização de verdade é do backend.
 */
export interface PermissoesService {
  snapshot(): PermissoesState;
  subscribe(listener: () => void): () => void;
  salvar(perfil: PermProfile, perms: Record<string, boolean>): Promise<void>;
}
