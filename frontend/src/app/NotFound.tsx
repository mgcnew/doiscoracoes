import { ButtonLink, EmptyState } from '@/components/ui';
import { Page } from '@/components/layout/Page';

export function NotFound() {
  return (
    <Page>
      <EmptyState
          asPageTitle
        icon="alerta"
        title="Página não encontrada"
        action={
          <ButtonLink to="/" variant="primary">
            Voltar ao início
          </ButtonLink>
        }
      >
        O endereço pode ter mudado. Use o menu para chegar à tela que procura.
      </EmptyState>
    </Page>
  );
}
