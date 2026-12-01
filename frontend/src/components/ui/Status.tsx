import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { Icon } from './Icon';
import type { IconName } from './icons';
import { TONE_CLASSES, type Tone } from './tone';

interface StatusPillProps {
  tone: Tone;
  children: ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

/** Pílula de situação com ponto colorido + texto. */
export function StatusPill({ tone, children, size = 'sm', className }: StatusPillProps) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap text-13',
        size === 'sm' ? 'px-2.5 py-[3px]' : 'px-2.5 py-1',
        TONE_CLASSES[tone].pill,
        className,
      )}
    >
      <span aria-hidden className={cx('size-[7px] rounded-full', TONE_CLASSES[tone].dot)} />
      {children}
    </span>
  );
}

export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  return <span aria-hidden className={cx('size-[7px] flex-none rounded-full', TONE_CLASSES[tone].dot, className)} />;
}

/** Etiqueta pequena com ícone (ex.: "Vencida"). */
export function Tag({ tone, icon, children, className }: { tone: Tone; icon?: IconName; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-[5px] rounded-full px-2 py-0.5 text-12 font-bold whitespace-nowrap',
        TONE_CLASSES[tone].pill,
        className,
      )}
    >
      {icon && <Icon name={icon} size={13} />}
      {children}
    </span>
  );
}

interface BannerProps {
  tone: Tone;
  title: ReactNode;
  children?: ReactNode;
  icon?: IconName;
  action?: ReactNode;
  role?: 'status' | 'alert';
  className?: string;
}

/** Aviso no meio da tela: fica até ser resolvido. */
export function Banner({ tone, title, children, icon, action, role = 'status', className }: BannerProps) {
  const defaultIcon: IconName = tone === 'success' ? 'ok' : tone === 'info' ? 'info' : 'alerta';
  return (
    <div role={role} className={cx('flex items-start gap-3 rounded-14 border px-4 py-3.5', TONE_CLASSES[tone].box, className)}>
      <Icon name={icon ?? defaultIcon} size={20} className={TONE_CLASSES[tone].icon} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <strong className="text-14 font-semibold">{title}</strong>
        {children && <span className="text-14 text-body">{children}</span>}
      </div>
      {action}
    </div>
  );
}

/** Quadrado de ícone colorido (alertas do painel). */
export function ToneIcon({ tone, icon, size = 36 }: { tone: Tone; icon: IconName; size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={cx('flex flex-none items-center justify-center rounded-10', TONE_CLASSES[tone].pill)}
    >
      <Icon name={icon} size={18} />
    </span>
  );
}
