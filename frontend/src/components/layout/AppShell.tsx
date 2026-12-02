import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Avatar, Icon, IconButton, Modal } from '@/components/ui';
import { BOTTOM_TABS } from '@/domain/access';
import { moduloDoCaminho, podeVer } from '@/domain/user';
import { useUser, useSession } from '@/app/session';
import { services } from '@/services';
import { cx } from '@/lib/cx';
import { Logo } from './Logo';
import { navFor } from './nav';
import { AlertsDialog } from './AlertsDialog';

function isActive(pathname: string, path: string) {
  return pathname === path || pathname.startsWith(path + '/');
}

/**
 * Layout interno responsivo.
 * - ≥ 1280 px: menu lateral completo (256 px), como no artboard desktop.
 * - 768–1279 px: trilho de ícones (76 px), como no artboard tablet.
 * - < 768 px: barra inferior de até 5 itens por perfil + "Mais".
 */
export function AppShell() {
  const user = useUser();
  const { signOut } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const groups = navFor(user);
  const tabs = BOTTOM_TABS[user.profile].filter((t) => {
    const mod = moduloDoCaminho(t.path);
    return !mod || podeVer(user, mod);
  });
  const showMore = user.profile !== 'entregador';
  const [moreOpen, setMoreOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  // Um item ativo por vez: o de caminho mais longo que casa com a URL.
  const allPaths = [...groups.flatMap((g) => g.items.map((i) => i.path)), '/configuracoes'];
  const activePath = allPaths.filter((p) => isActive(pathname, p)).sort((a, b) => b.length - a.length)[0];
  const activeTab = tabs.map((t) => t.path).filter((p) => isActive(pathname, p)).sort((a, b) => b.length - a.length)[0];
  const isRootTab = tabs.some((t) => t.path === pathname);

  const switchPerson = () => {
    setProfileOpen(false);
    setMoreOpen(false);
    signOut();
    navigate('/entrar');
  };

  return (
    <div className="flex min-h-dvh bg-bg">
      {/* Menu lateral completo */}
      <nav
        aria-label="Menu principal"
        className="sticky top-0 hidden h-dvh w-64 flex-none flex-col gap-[18px] overflow-y-auto border-r border-line bg-surface px-3.5 pt-5 pb-6 xl:flex"
      >
        <Link to="/" aria-label="Início" className="ml-1.5 block">
          <Logo width={196} />
        </Link>
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="flex items-center gap-2.5 rounded-12 border border-line bg-surface p-2.5 text-left text-ink hover:bg-hover"
        >
          <Avatar initials={user.initials} tone={user.avatar} size={36} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-14 font-semibold">{user.name}</span>
            <span className="text-13 text-meta">{user.roleLabel}</span>
          </span>
          <Icon name="chevronBaixo" size={18} />
        </button>
        <div className="flex flex-1 flex-col gap-3.5">
          {groups.map((g) => (
            <div key={g.label || 'inicio'} className="flex flex-col gap-0.5">
              {g.label && <span className="px-2.5 pb-1 text-12 font-semibold text-label">{g.label}</span>}
              {g.items.map((it) => {
                const on = it.path === activePath;
                return (
                  <NavLink
                    key={it.id}
                    to={it.path}
                    aria-current={on ? 'page' : undefined}
                    className={cx(
                      'flex items-center gap-3 rounded-10 px-2.5 py-[9px] text-15 no-underline',
                      on ? 'bg-wine-50 font-semibold text-wine hover:text-wine' : 'font-medium text-ink-2 hover:bg-hover hover:text-ink-2',
                    )}
                  >
                    <Icon name={it.icon} size={20} />
                    <span className="flex-1">{it.label}</span>
                    {it.badge && (
                      <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-[11px] bg-wine px-[7px] text-12 font-bold text-white">
                        {it.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </div>
        {podeVer(user, 'configuracoes') && (
          <NavLink
            to="/configuracoes"
            aria-current={activePath === '/configuracoes' ? 'page' : undefined}
            className={cx(
              'flex items-center gap-3 rounded-10 px-2.5 py-[9px] text-15 no-underline',
              activePath === '/configuracoes' ? 'bg-wine-50 font-semibold text-wine' : 'text-body hover:bg-hover hover:text-body',
            )}
          >
            <Icon name="config" size={20} />
            <span>Configurações</span>
          </NavLink>
        )}
      </nav>

      {/* Trilho de ícones (tablet) */}
      <nav
        aria-label="Menu principal"
        className="sticky top-0 hidden h-dvh w-[76px] flex-none flex-col items-center gap-3.5 overflow-y-auto border-r border-line bg-surface py-4 md:flex xl:hidden"
      >
        <button
          type="button"
          aria-label={`Perfil de ${user.name}, ${user.roleLabel.toLowerCase()}`}
          onClick={() => setProfileOpen(true)}
          className="rounded-full border-0 bg-transparent p-0"
        >
          <Avatar initials={user.initials} tone={user.avatar} size={44} />
        </button>
        {groups.map((g) => (
          <div key={g.label || 'inicio'} className="flex flex-col items-center gap-1 border-t border-bar-bg pt-2">
            {g.items.map((it) => {
              const on = it.path === activePath;
              return (
                <NavLink
                  key={it.id}
                  to={it.path}
                  aria-label={it.label}
                  title={it.label}
                  aria-current={on ? 'page' : undefined}
                  className={cx(
                    'relative flex h-12 w-[52px] items-center justify-center rounded-12 no-underline',
                    on ? 'bg-wine-50 text-wine hover:text-wine' : 'text-body hover:bg-hover hover:text-body',
                  )}
                >
                  <Icon name={it.icon} size={22} />
                  {it.badge && (
                    <span
                      aria-hidden
                      className="absolute top-1 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-[9px] bg-wine px-1 text-11 font-bold text-white"
                    >
                      {it.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
        {podeVer(user, 'configuracoes') && (
          <NavLink
            to="/configuracoes"
            aria-label="Configurações"
            title="Configurações"
            className={cx(
              'mt-auto flex h-12 w-[52px] items-center justify-center rounded-12 no-underline',
              activePath === '/configuracoes' ? 'bg-wine-50 text-wine' : 'text-body hover:bg-hover hover:text-body',
            )}
          >
            <Icon name="config" size={22} />
          </NavLink>
        )}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topo do celular nas telas principais de cada aba */}
        {isRootTab && (
          <header className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-1 md:hidden">
            <Link to="/" aria-label="Início">
              <Logo width={136} />
            </Link>
            <div className="flex items-center gap-2">
              <IconButton icon="sino" label="Avisos (4)" dot onClick={() => setAlertsOpen(true)} />
              <button
                type="button"
                aria-label={`Perfil de ${user.name}`}
                onClick={() => setProfileOpen(true)}
                className="rounded-full border-0 bg-transparent p-0"
              >
                <Avatar initials={user.initials} tone={user.avatar} size={44} />
              </button>
            </div>
          </header>
        )}

        <Outlet context={{ openAlerts: () => setAlertsOpen(true) }} />

        {/* Barra inferior (celular) */}
        <nav
          aria-label="Navegação principal"
          className="sticky bottom-0 z-30 mt-auto grid border-t border-line bg-surface px-1.5 pt-1.5 pb-[max(22px,env(safe-area-inset-bottom))] md:hidden"
          style={{ gridTemplateColumns: `repeat(${tabs.length + (showMore ? 1 : 0)}, minmax(0, 1fr))` }}
        >
          {tabs.map((t) => {
            const on = t.path === activeTab;
            return (
              <NavLink
                key={t.path}
                to={t.path}
                aria-current={on ? 'page' : undefined}
                className={cx(
                  'flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-center text-12 leading-tight no-underline',
                  on ? 'font-bold text-wine hover:text-wine' : 'font-medium text-support hover:text-support',
                )}
              >
                <span className={cx('flex h-[30px] w-[52px] items-center justify-center rounded-[15px]', on && 'bg-wine-50')}>
                  <Icon name={t.icon} size={22} />
                </span>
                <span>{t.label}</span>
              </NavLink>
            );
          })}
          {showMore && (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 border-0 bg-transparent text-12 font-medium text-support"
            >
              <span className="flex h-[30px] w-[52px] items-center justify-center">
                <Icon name="mais" size={22} />
              </span>
              <span>Mais</span>
            </button>
          )}
        </nav>
      </div>

      {/* Menu completo no celular */}
      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Menu" variant="sheet">
        <div className="flex flex-col gap-3">
          {groups.map((g) => (
            <div key={g.label || 'inicio'} className="flex flex-col gap-0.5">
              {g.label && <span className="px-2.5 pb-1 text-12 font-semibold text-label">{g.label}</span>}
              {g.items.map((it) => (
                <Link
                  key={it.id}
                  to={it.path}
                  onClick={() => setMoreOpen(false)}
                  className={cx(
                    'flex min-h-11 items-center gap-3 rounded-10 px-2.5 text-15 no-underline',
                    it.path === activePath ? 'bg-wine-50 font-semibold text-wine' : 'font-medium text-ink-2',
                  )}
                >
                  <Icon name={it.icon} size={20} />
                  <span className="flex-1">{it.label}</span>
                  {it.badge && (
                    <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-[11px] bg-wine px-[7px] text-12 font-bold text-white">
                      {it.badge}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          ))}
          {podeVer(user, 'configuracoes') && (
            <Link to="/configuracoes" onClick={() => setMoreOpen(false)} className="flex min-h-11 items-center gap-3 rounded-10 px-2.5 text-15 text-body no-underline">
              <Icon name="config" size={20} />
              Configurações
            </Link>
          )}
          <button
            type="button"
            onClick={switchPerson}
            className="flex min-h-11 items-center gap-3 rounded-10 border-0 bg-transparent px-2.5 text-left text-15 font-semibold text-wine"
          >
            <Icon name="pessoa" size={20} />
            Trocar de pessoa
          </button>
        </div>
      </Modal>

      {/* Perfil */}
      <Modal open={profileOpen} onClose={() => setProfileOpen(false)} title={user.name} subtitle={user.roleLabel} width={380}>
        <p className="m-0 text-14 text-body">
          {services.auth.demo
            ? 'Protótipo com dados de demonstração. O acesso é simulado: o perfil escolhido só muda o menu e a tela inicial.'
            : 'Seu acesso é conferido pelo servidor. As telas ainda mostram dados de demonstração.'}
        </p>
        <button
          type="button"
          onClick={switchPerson}
          className="h-12 rounded-12 border border-field bg-surface font-semibold text-ink hover:bg-hover"
        >
          Trocar de pessoa
        </button>
      </Modal>

      <AlertsDialog open={alertsOpen} onClose={() => setAlertsOpen(false)} />
    </div>
  );
}
