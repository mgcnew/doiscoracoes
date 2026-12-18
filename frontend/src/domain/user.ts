import type { AvatarTone } from '@/components/ui';
import { HOME_BY_PROFILE, MODULES, canSee, type ModuleId, type ProfileId } from './access';
import { TODAS_PERMISSOES, permissoesIniciais, type PermissaoId } from './equipe';

export interface StaffUser {
  escalaAtiva?: boolean;
  entregaSimultanea?: boolean;
  id: string;
  initials: string;
  name: string;
  /** Rótulo do perfil como aparece na tela (com gênero). */
  roleLabel: string;
  profile: ProfileId;
  avatar: AvatarTone;
  /** Texto da tela inicial, ex.: "Mesas". */
  homeLabel: string;
  /** Tela inicial própria (atendente escolhe Mesas ou Pedidos, C-06); sem ela, vale a do perfil. */
  homePath?: string;
  /** Permissões da pessoa, vindas do backend. Sem elas (demonstração), vale o padrão do perfil. */
  permissoes?: PermissaoId[];
  /** FOT-001: foto da pessoa (endereço na API, ou data: na demonstração). */
  foto?: string;
}

export const homePathOf = (u: StaffUser) => u.homePath ?? HOME_BY_PROFILE[u.profile].path;

/**
 * Módulos que, além do perfil, pedem uma permissão da pessoa (qualquer uma da lista):
 * Financeiro e Relatórios só com a permissão específica (C-09); Caixa para quem opera
 * ou confere turnos. É organização do menu; quem barra de verdade é o backend.
 */
export const PERMISSAO_DO_MODULO: Partial<Record<ModuleId, PermissaoId[]>> = {
  caixa: ['cx_proprio', 'cx_outros'],
  financeiro: ['fin_ver'],
  relatorios: ['fin_ver'],
};

export function permissoesDe(u: Pick<StaffUser, 'profile' | 'permissoes'>): PermissaoId[] {
  if (u.profile === 'proprietario') return TODAS_PERMISSOES;
  return u.permissoes ?? permissoesIniciais(u.profile);
}

export function tem(u: Pick<StaffUser, 'profile' | 'permissoes'>, p: PermissaoId): boolean {
  return permissoesDe(u).includes(p);
}

/** Módulos que uma permissão abre mesmo para perfis que não os veem (CFG-001: Configurações do dia a dia). */
export const LIBERADO_POR_PERMISSAO: Partial<Record<ModuleId, PermissaoId>> = {
  configuracoes: 'cfg_dia_a_dia',
};

/** O módulo aparece para a pessoa: o perfil permite e, se o módulo pedir, ela tem a permissão. */
export function podeVer(u: Pick<StaffUser, 'profile' | 'permissoes'>, module: ModuleId): boolean {
  const libera = LIBERADO_POR_PERMISSAO[module];
  if (libera && tem(u, libera)) return true;
  const exige = PERMISSAO_DO_MODULO[module];
  return canSee(module, u.profile) && (!exige || exige.some((p) => tem(u, p)));
}

/** Módulo dono de um caminho do menu (ex.: `/pedidos/novo` → pedidos), se houver. */
export function moduloDoCaminho(path: string): ModuleId | undefined {
  return Object.values(MODULES).find((m) => path === m.path || path.startsWith(`${m.path}/`))?.id;
}
