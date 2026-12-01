import { cx } from '@/lib/cx';

export type AvatarTone = 'wine' | 'gold' | 'green' | 'blue' | 'neutral';

const TONES: Record<AvatarTone, string> = {
  wine: 'bg-wine-50 text-wine',
  gold: 'bg-gold-50 text-gold-ink',
  green: 'bg-ok-bg text-ok-ink',
  blue: 'bg-info-bg text-info-ink',
  neutral: 'bg-chip text-body',
};

export function Avatar({ initials, tone = 'wine', size = 36, className }: { initials: string; tone?: AvatarTone; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      className={cx('flex flex-none items-center justify-center rounded-full font-bold', TONES[tone], className)}
    >
      {initials}
    </span>
  );
}
