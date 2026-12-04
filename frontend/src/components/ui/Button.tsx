import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cx } from '@/lib/cx';
import { buttonClasses, type ButtonSize, type ButtonVariant } from './buttonClasses';
import { Icon } from './Icon';
import type { IconName } from './icons';

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconSize?: number;
  block?: boolean;
  children?: ReactNode;
}

type ButtonProps = CommonProps & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean };

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  iconSize,
  block,
  loading,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, block, cx(loading && 'opacity-85', className))}
      data-variant={variant}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <Icon name="carregando" size={16} className="animate-dc-spin" />
      ) : (
        icon && <Icon name={icon} size={iconSize ?? (size === 'lg' ? 20 : 18)} />
      )}
      {children}
    </button>
  );
}

type ButtonLinkProps = CommonProps & LinkProps;

export function ButtonLink({ variant = 'secondary', size = 'md', icon, iconSize, block, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={buttonClasses(variant, size, block, className)} {...rest}>
      {icon && <Icon name={icon} size={iconSize ?? (size === 'lg' ? 20 : 18)} />}
      {children}
    </Link>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  label: string;
  size?: number;
  iconSize?: number;
  dot?: boolean;
}

/** Botão só com ícone, área de toque mínima de 44 px. */
export function IconButton({ icon, label, size = 44, iconSize = 20, dot, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      style={{ width: size, height: size }}
      className={cx(
        'relative inline-flex flex-none items-center justify-center rounded-12 border border-line bg-surface text-ink hover:bg-hover',
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={iconSize} />
      {dot && (
        <span aria-hidden className="absolute top-[9px] right-[10px] size-2 rounded-full border-2 border-white bg-bad box-content" />
      )}
    </button>
  );
}
