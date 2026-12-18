import { HOME_BY_PROFILE, MODULES, NAV_GROUPS, type ModuleId } from '@/domain/access';
import { podeVer, type StaffUser } from '@/domain/user';
import type { IconName } from '@/components/ui';

export interface NavItem {
  id: ModuleId | 'mesas';
  label: string;
  icon: IconName;
  path: string;
  badge?: string;
}

/** Contadores do menu (simulados; virão do backend). */
/** Contador do protótipo; com a API não há número fixo. */
export const NAV_BADGES: Partial<Record<ModuleId, string>> = import.meta.env.VITE_API_URL ? {} : { pedidos: '10' };

export function navFor(user: StaffUser): Array<{ label: string; items: NavItem[] }> {
  const { profile } = user;
  const home = HOME_BY_PROFILE[profile].path;
  // Se a tela inicial do perfil já é outro módulo do menu (ex.: caixa), "Início" seria repetido.
  const homeIsModule = Object.values(MODULES).some((m) => m.id !== 'painel' && m.path === home);
  // UX-07: o mapa de mesas no menu, logo abaixo de Pedidos, para quem cria pedidos e não o tem como tela inicial.
  const comMesas = podeVer(user, 'pedidos') && profile !== 'entregador' && home !== '/mesas';
  return NAV_GROUPS.map((g) => ({
    label: g.label,
    items: g.items
      .filter((id) => (podeVer(user, id) || (id === 'entregas' && user.entregaSimultanea)) && !(id === 'painel' && homeIsModule))
      .flatMap((id): NavItem[] => {
        if (id === 'entregas' && user.entregaSimultanea) return [{ id, label: 'Minhas entregas', icon: 'entregas', path: '/entregador' }];
        const m = MODULES[id];
        const path = id === 'painel' ? HOME_BY_PROFILE[profile].path : m.path;
        const item: NavItem = { id, label: m.label, icon: m.icon, path, badge: NAV_BADGES[id] };
        return id === 'pedidos' && comMesas ? [item, { id: 'mesas', label: 'Mesas', icon: 'mesas', path: '/mesas' }] : [item];
      }),
  })).filter((g) => g.items.length > 0);
}
