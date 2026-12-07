import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { Icon } from './Icon';
import type { IconName } from './icons';

export function EmptyState({
  icon = 'pedidos',
  title,
  children,
  action,
  className,
  asPageTitle,
}: {
  icon?: IconName;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** Usa <h1> quando o estado vazio é o conteúdo principal da página. */
  asPageTitle?: boolean;
}) {
  return (
    <div className={cx('flex flex-col items-center gap-2 px-5 py-6 text-center', className)}>
      <span aria-hidden className="flex size-[52px] items-center justify-center rounded-16 bg-hover text-wine">
        <Icon name={icon} size={26} />
      </span>
      {asPageTitle ? <h1 className="m-0 text-16 font-semibold">{title}</h1> : <strong className="text-16 font-semibold">{title}</strong>}
      {children && <span className="max-w-[420px] text-14 text-support">{children}</span>}
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  );
}

export function LoadingRows({ rows = 3, label = 'Carregando' }: { rows?: number; label?: string }) {
  const widths = [
    ['55%', '22%'],
    ['42%', '18%'],
    ['60%', '20%'],
  ];
  return (
    <div aria-busy="true" aria-label={label} className="esqueleto-atrasado flex flex-col gap-3.5 py-2">
      {Array.from({ length: rows }, (_, i) => {
        const w = widths[i % widths.length] ?? ['50%', '20%'];
        return (
          <div key={i} className="flex justify-between gap-3">
            <span className="skeleton h-3.5" style={{ width: w[0] }} />
            <span className="skeleton h-3.5" style={{ width: w[1] }} />
          </div>
        );
      })}
    </div>
  );
}

export function ErrorState({ title, children, onRetry }: { title: ReactNode; children?: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex gap-3 rounded-14 border border-bad-line bg-bad-bg px-4 py-3.5">
      <Icon name="alerta" size={20} className="text-bad-ink" />
      <div className="flex flex-1 flex-col gap-1">
        <strong className="text-14 font-semibold">{title}</strong>
        {children && <span className="text-14 text-body">{children}</span>}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="self-start border-0 bg-transparent p-0 text-14 font-semibold text-ink underline"
          >
            Tentar de novo
          </button>
        )}
      </div>
    </div>
  );
}
