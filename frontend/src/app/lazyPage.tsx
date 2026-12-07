import { Suspense, lazy, type ComponentType } from 'react';
import { Card, LoadingRows } from '@/components/ui';
import { Page } from '@/components/layout/Page';

// eslint-disable-next-line react-refresh/only-export-components -- fábrica de telas lazy, não é componente de UI
function PageFallback() {
  return (
    <Page busy>
      <Card className="esqueleto-atrasado p-5">
        <LoadingRows label="Carregando tela" />
      </Card>
    </Page>
  );
}

/** Carrega uma tela sob demanda (export nomeado) com o estado "carregando" do design. */
export function page<K extends string>(loader: () => Promise<Record<K, ComponentType<object>>>, name: K) {
  const Lazy = lazy(async () => {
    const mod = await loader();
    const Comp: ComponentType<object> = mod[name];
    return { default: Comp };
  });
  return function LazyPage() {
    return (
      <Suspense fallback={<PageFallback />}>
        <Lazy />
      </Suspense>
    );
  };
}
