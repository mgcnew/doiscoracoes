import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ButtonLink, EmptyState } from '@/components/ui';
import { Page } from '@/components/layout/Page';
import { HOME_BY_PROFILE, MODULES, canSee, type ModuleId, type ProfileId } from '@/domain/access';
import { useSession } from './session';

/** Exige uma pessoa escolhida no acesso (sessão simulada). */
export function RequireUser({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const location = useLocation();
  if (!user) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

/**
 * Esconde módulos que o perfil não usa (matriz da Arquitetura).
 * É organização de interface, não segurança: o backend deve validar.
 */
export function RequireModule({ module, only, children }: { module: ModuleId; only?: ProfileId[]; children: ReactNode }) {
  const { user } = useSession();
  if (!user) return null;
  const allowed = canSee(module, user.profile) && (!only || only.includes(user.profile));
  if (!allowed) {
    return (
      <Page>
        <EmptyState
          asPageTitle
          icon="permissoes"
          title={`${MODULES[module].label} não está no seu perfil`}
          action={
            <ButtonLink to={HOME_BY_PROFILE[user.profile].path} variant="primary">
              Ir para a tela inicial
            </ButtonLink>
          }
        >
          Peça a Vanessa ou Valdeci para ajustar suas permissões.
        </EmptyState>
      </Page>
    );
  }
  return <>{children}</>;
}

export function HomeRedirect() {
  const { user } = useSession();
  if (!user) return <Navigate to="/entrar" replace />;
  return <Navigate to={HOME_BY_PROFILE[user.profile].path} replace />;
}
