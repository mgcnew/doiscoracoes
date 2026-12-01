import type { AvatarTone } from '@/components/ui';
import type { ProfileId } from './access';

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
}
