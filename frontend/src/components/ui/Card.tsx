import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '@/lib/cx';

interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article' | 'aside';
  /** Raio do painel: 16 (padrão), 18 em telas de gestão, 14 em blocos compactos. */
  radius?: 14 | 16 | 18;
  bordered?: boolean;
  children?: ReactNode;
}

const RADIUS = { 14: 'rounded-14', 16: 'rounded-16', 18: 'rounded-18' } as const;

export function Card({ as: Tag = 'div', radius = 16, bordered = true, className, children, ...rest }: CardProps) {
  return (
    <Tag className={cx('bg-surface min-w-0', bordered && 'border border-line', RADIUS[radius], className)} {...rest}>
      {children}
    </Tag>
  );
}

/** Painel de "estimativa": borda tracejada azul. Nunca parecido com valor registrado. */
export function EstimateCard({ className, children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <article className={cx('rounded-16 border-[1.5px] border-dashed border-est-line bg-est-bg', className)} {...rest}>
      {children}
    </article>
  );
}

/** Faixa financeira (#EFEBE8) que separa dinheiro da operação. */
export function MoneyBand({ className, children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <section className={cx('rounded-20 bg-band', className)} {...rest}>
      {children}
    </section>
  );
}
