/** Permissões por perfil (tela "Usuários e permissões"). Organização de interface, não segurança. */

export type PermProfile = 'ger' | 'op' | 'at' | 'en';

export interface PermUser {
  ini: string;
  nome: string;
  acesso: string;
  perfil: string;
  owner?: boolean;
}

export interface PermGroup {
  nome: string;
  perms: Array<{ id: string; label: string; help?: string; lockedFor?: PermProfile }>;
}

/** Permissão ligada ou desligada, por perfil. */
export type PermMatrix = Record<PermProfile, Record<string, boolean>>;

/** Quantas permissões do perfil mudaram em relação ao que está salvo. */
export const alteracoes = (atual: Record<string, boolean>, salvo: Record<string, boolean>) => Object.keys(atual).filter((k) => atual[k] !== salvo[k]).length;
