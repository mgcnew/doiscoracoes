/** Situações do design system: cor, ícone e texto, nunca só a cor. */
export type Tone = 'warning' | 'info' | 'success' | 'neutral' | 'danger';

export const TONE_CLASSES: Record<Tone, { pill: string; dot: string; box: string; icon: string }> = {
  warning: { pill: 'bg-warn-bg text-warn-ink', dot: 'bg-warn', box: 'bg-warn-bg border-warn-line', icon: 'text-warn-ink' },
  info: { pill: 'bg-info-bg text-info-ink', dot: 'bg-info', box: 'bg-info-bg border-[#C5D7F1]', icon: 'text-info-ink' },
  success: { pill: 'bg-ok-bg text-ok-ink', dot: 'bg-ok', box: 'bg-ok-bg border-[#BFE0CC]', icon: 'text-ok-ink' },
  neutral: { pill: 'bg-chip text-body', dot: 'bg-icon', box: 'bg-chip border-[#E0D9D6]', icon: 'text-body' },
  danger: { pill: 'bg-bad-bg text-bad-ink', dot: 'bg-bad', box: 'bg-bad-bg border-bad-line', icon: 'text-bad-ink' },
};
