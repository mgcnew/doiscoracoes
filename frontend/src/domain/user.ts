import type { AvatarTone } from '@/components/ui';
import { HOME_BY_PROFILE, type ProfileId } from './access';

export interface StaffUser {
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
}

export const homePathOf = (u: StaffUser) => u.homePath ?? HOME_BY_PROFILE[u.profile].path;
