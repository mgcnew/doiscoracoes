import { cx } from '@/lib/cx';
import { enderecoDaFoto } from '@/lib/foto';

export type AvatarTone = 'wine' | 'gold' | 'green' | 'blue' | 'neutral';

const TONES: Record<AvatarTone, string> = {
  wine: 'bg-wine-50 text-wine',
  gold: 'bg-gold-50 text-gold-ink',
  green: 'bg-ok-bg text-ok-ink',
  blue: 'bg-info-bg text-info-ink',
  neutral: 'bg-chip text-body',
};

/** Iniciais num círculo colorido; com foto (FOT-001), a foto no lugar delas. */
export function Avatar({ initials, tone = 'wine', size = 36, className, foto }: { initials: string; tone?: AvatarTone; size?: number; className?: string; foto?: string | null }) {
  const src = enderecoDaFoto(foto);
  if (src) return <img src={src} alt="" aria-hidden style={{ width: size, height: size }} className={cx('flex-none rounded-full bg-chip object-cover', className)} />;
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
