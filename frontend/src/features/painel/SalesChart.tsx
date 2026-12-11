import type { CSSProperties } from 'react';
import { barHeight, type SalesPeriod } from '@/domain/painel';
import { brl0, brlK } from '@/lib/format';
import { cx } from '@/lib/cx';

interface Props {
  period: SalesPeriod;
  compact?: boolean;
}

/** Gráfico de barras do design: hora atual em dourado, horas futuras tracejadas, intervalo como traço. */
export function SalesChart({ period, compact }: Props) {
  const values = period.bars.map((b) => b.value).filter((v): v is number => typeof v === 'number');
  const max = Math.max(...values, 0);
  const n = period.bars.length;
  const showVals = !compact || n <= 7;
  const full = compact ? 104 : 112;

  return (
    <div
      role="img"
      aria-label={`${period.chartTitle}: ` + period.bars.filter((b) => b.value !== null).map((b) => `${b.label} ${brl0(b.value ?? 0)}`).join(', ')}
      className="grid gap-y-1.5"
      style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, columnGap: compact && n > 7 ? 4 : 8 }}
    >
      {period.bars.map((b, i) => {
        const now = b.kind === 'now';
        return (
          <div key={b.label} aria-hidden className={cx('flex flex-col items-stretch justify-end', compact ? 'h-[150px] gap-[5px]' : 'h-[168px] gap-1.5')}>
            {now &&
              (compact ? (
                <span className="size-1.5 self-center rounded-full bg-gold" />
              ) : (
                <span className="self-center rounded-6 bg-gold-50 px-1.5 py-px text-11 font-bold text-gold-ink">agora</span>
              ))}
            {showVals && b.value !== null && (
              <span className={cx('text-center whitespace-nowrap text-body', compact ? 'text-11' : 'text-12')}>
                {compact ? brlK(b.value) : brl0(b.value)}
              </span>
            )}
            {b.kind === 'closed' ? (
              <div className="h-0.5 rounded-[2px] bg-off" />
            ) : b.kind === 'future' ? (
              <div className={cx('border-[1.5px] border-dashed border-dash', compact ? 'h-[22px] rounded-t-[5px] rounded-b-[2px]' : 'h-7 rounded-t-6 rounded-b-[2px]')} />
            ) : (
              <div
                // GRF-001: as barras sobem da base, uma após a outra, ao abrir e ao trocar de período.
                className={cx('animate-dc-barra-y bg-wine', compact ? 'rounded-t-[5px] rounded-b-[2px]' : 'rounded-t-6 rounded-b-[2px]')}
                style={{
                  '--atraso': `${Math.round((i * 420) / Math.max(1, n - 1))}ms`,
                  height: barHeight(b.value ?? 0, max, full),
                  boxShadow: now ? `inset 0 ${compact ? 3 : 4}px 0 var(--color-gold)` : undefined,
                } as CSSProperties}
              />
            )}
            <span
              className={cx(
                'border-t border-line text-center whitespace-nowrap text-meta',
                compact ? 'pt-[5px] text-11' : 'pt-1.5 text-12',
              )}
            >
              {compact ? b.labelShort : b.label}
            </span>
          </div>
        );
      })}
      {period.bands && (
        <>
          <div aria-hidden className="border-t-2 border-gold-band pt-1 text-center text-12 text-meta" style={{ gridColumn: '1 / span 5' }}>
            {compact ? 'Almoço' : 'Almoço, restaurante'}
          </div>
          <div aria-hidden className="border-t-2 border-gold-band pt-1 text-center text-12 text-meta" style={{ gridColumn: '8 / span 6' }}>
            Noite, pizzaria
          </div>
        </>
      )}
    </div>
  );
}
