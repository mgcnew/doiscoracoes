import { cx } from '@/lib/cx';

/** `info`, `success` e `dark`: as cores das etapas do pedido (Em preparo, Pronto, Em entrega), nos botões que levam a elas. */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet' | 'info' | 'success' | 'dark' | 'successSoft';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'border-0 bg-wine text-white hover:bg-wine-700 hover:text-white',
  secondary: 'border border-field bg-surface text-ink hover:bg-hover hover:text-ink',
  quiet: 'border border-line bg-surface text-ink hover:bg-hover hover:text-ink',
  ghost: 'border-0 bg-transparent text-wine hover:bg-wine-50',
  danger: 'border border-[#E8B9B4] bg-surface text-bad-ink hover:bg-bad-bg hover:text-bad-ink',
  // Tons escuros de cada cor, para o texto branco ter leitura (contraste acima de 4,5:1).
  info: 'border-0 bg-info-ink text-white hover:bg-[#183f75] hover:text-white',
  success: 'border-0 bg-ok-ink text-white hover:bg-[#124a2c] hover:text-white',
  dark: 'border-0 bg-ink text-white hover:bg-black hover:text-white',
  // Quadro de pedidos: a ação de rotina em tom suave, para só a mais importante ser cheia.
  successSoft: 'border-0 bg-ok-bg text-ok-ink hover:bg-[#d4ecde] hover:text-ok-ink',
};

const SIZE: Record<ButtonSize, string> = {
  sm: 'h-10 px-3.5 rounded-10 text-14 gap-2',
  md: 'h-11 px-4 rounded-12 gap-2',
  lg: 'h-14 px-5 rounded-14 text-17 gap-2.5',
};

const DISABLED = 'disabled:border-0 disabled:bg-[#EDE8E5] disabled:text-icon';

export function buttonClasses(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', block = false, extra?: string) {
  return cx(
    'inline-flex items-center justify-center font-semibold whitespace-nowrap no-underline transition-colors select-none',
    VARIANT[variant],
    SIZE[size],
    DISABLED,
    block && 'w-full',
    extra,
  );
}

