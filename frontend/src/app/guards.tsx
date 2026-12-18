import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ButtonLink, EmptyState } from '@/components/ui';
import { Page } from '@/components/layout/Page';
import { MODULES, type ModuleId, type ProfileId } from '@/domain/access';
import type { PermissaoId } from '@/domain/equipe';
import { telaInicialNoAparelho } from '@/lib/aparelho';
import { homePathOf, podeVer, tem } from '@/domain/user';
import { useSession } from './session';

/** Exige uma pessoa com sessão (simulada ou da API, conforme `services/index.ts`). */
export function RequireUser({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const location = useLocation();
  if (!user) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

/**
 * Esconde módulos que a pessoa não usa: matriz do perfil (Arquitetura) e permissões individuais.
 * É organização de interface, não segurança: o backend deve validar.
 */
export function RequireModule({
  module,
  only,
  need,
  children,
}: {
  module: ModuleId;
  only?: ProfileId[];
  /** Permissão da pessoa que a tela exige, além do módulo (ex.: cozinha, D-05). */
  need?: PermissaoId;
  children: ReactNode;
}) {
  const { user } = useSession();
  if (!user) return null;
  const entregaPropria = module === 'entregas' && only?.includes('entregador') && user.entregaSimultanea;
  const allowed = (entregaPropria || (podeVer(user, module) && (!only || only.includes(user.profile)))) && (!need || tem(user, need));
  if (!allowed) {
    return (
      <Page>
        <EmptyState
          asPageTitle
          icon="permissoes"
          title={`${MODULES[module].label} não está no seu perfil`}
          action={
            <ButtonLink to={telaInicialNoAparelho(homePathOf(user))} variant="primary">
              Ir para a tela inicial
            </ButtonLink>
          }
        >
          Peça a um proprietário para ajustar suas permissões.
        </EmptyState>
      </Page>
    );
  }
  return <>{children}</>;
}

export function HomeRedirect() {
  const { user } = useSession();
  if (!user) return <Navigate to="/entrar" replace />;
  return <Navigate to={telaInicialNoAparelho(homePathOf(user))} replace />;
}
