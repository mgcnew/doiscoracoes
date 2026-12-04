import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/ui';
import { cx } from '@/lib/cx';

/** Área de conteúdo com os espaçamentos do design por tamanho de tela. */
export function Page({ children, className, wide, busy }: { children: ReactNode; className?: string; wide?: boolean; /** Carregando: na troca de tela, só aparece se demorar. */ busy?: boolean }) {
  return (
    <main
      aria-busy={busy || undefined}
      className={cx(
        'flex w-full min-w-0 flex-col gap-4 px-4 pt-3.5 pb-7 md:gap-6 md:px-6 md:pt-6 md:pb-10 xl:gap-7 xl:px-10 xl:pt-7 xl:pb-14',
        !wide && 'mx-auto max-w-[1600px]',
        className,
      )}
    >
      {children}
    </main>
  );
}

interface PageHeaderProps {
  title: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** No celular mostra a seta de voltar antes do título. */
  backTo?: string;
  backLabel?: string;
  size?: 'lg' | 'md';
}

export function PageHeader({ title, eyebrow, description, actions, backTo, backLabel = 'Voltar', size = 'md' }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 md:gap-4">
      <div className="flex min-w-0 items-start gap-1">
        {backTo && (
          <Link
            to={backTo}
            aria-label={backLabel}
            className="-ml-3 flex size-11 flex-none items-center justify-center text-ink hover:text-ink md:hidden"
          >
            <Icon name="chevronEsquerda" size={22} />
          </Link>
        )}
        <div className="flex min-w-0 flex-col gap-0.5 md:gap-1">
          {eyebrow && <p className="m-0 text-14 text-support">{eyebrow}</p>}
          <h1
            className={cx(
              'm-0 font-display leading-[1.1] font-semibold tracking-[-0.01em]',
              size === 'lg' ? 'text-28 md:text-34' : 'text-24 md:text-30',
              backTo && 'max-md:mt-[7px]',
            )}
          >
            {title}
          </h1>
          {description && <p className="m-0 text-14 text-support">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ id, title, description, action }: { id?: string; title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 id={id} className="m-0 font-display text-20 font-semibold md:text-22">
          {title}
        </h2>
        {description && <p className="m-0 text-13 text-support md:text-14">{description}</p>}
      </div>
      {action}
    </div>
  );
}
