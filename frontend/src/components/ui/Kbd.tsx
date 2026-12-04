import { cx } from '@/lib/cx';

/** Tecla de atalho ao lado de um botão. Só aparece em aparelho com mouse e teclado (computador do caixa). */
export function Kbd({ children, className }: { children: string; className?: string }) {
  return (
    <kbd
      aria-hidden
      className={cx(
        'hidden rounded-6 border border-current/25 px-1.5 py-px font-sans text-12 font-semibold opacity-75 pointer-fine:inline',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
