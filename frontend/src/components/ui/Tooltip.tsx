import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Dica com o tema do sistema (no lugar do `title` do navegador), à direita do elemento.
 * Aparece ao passar o mouse, com um pequeno atraso, e no foco pelo teclado; some ao sair,
 * ao rolar ou com Esc. Fica num portal, para não ser cortada por listas que rolam.
 * O nome acessível continua no próprio elemento (aria-label): a dica é só visual.
 */
export function Tooltip({ texto, children, className }: { texto: string; children: ReactNode; className?: string }) {
  const ancora = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const mostrar = (atraso: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = ancora.current?.getBoundingClientRect();
      if (r) setPos({ top: r.top + r.height / 2, left: r.right + 10 });
    }, atraso);
  };
  const esconder = () => {
    window.clearTimeout(timer.current);
    setPos(null);
  };

  useEffect(() => {
    if (!pos) return;
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && esconder();
    window.addEventListener('keydown', tecla);
    window.addEventListener('scroll', esconder, true);
    return () => {
      window.removeEventListener('keydown', tecla);
      window.removeEventListener('scroll', esconder, true);
    };
  }, [pos]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <span
      ref={ancora}
      // A classe passada substitui o padrão (ex.: "hidden xl:flex").
      className={className ?? 'flex'}
      onMouseEnter={() => mostrar(120)}
      onMouseLeave={esconder}
      onFocus={(e: FocusEvent) => (e.target as HTMLElement).matches(':focus-visible') && mostrar(0)}
      onBlur={esconder}
      onClick={esconder}
    >
      {children}
      {pos &&
        createPortal(
          <span
            aria-hidden
            style={{ top: pos.top, left: pos.left }}
            className="pointer-events-none fixed z-[70] -translate-y-1/2 animate-dc-dica rounded-9 bg-ink px-2.5 py-1.5 text-13 font-semibold whitespace-nowrap text-white shadow-[0_6px_18px_rgba(34,27,27,.2)] motion-reduce:animate-none"
          >
            <span aria-hidden className="absolute top-1/2 -left-1 size-2 -translate-y-1/2 rotate-45 rounded-[2px] bg-ink" />
            {texto}
          </span>,
          document.body,
        )}
    </span>
  );
}
