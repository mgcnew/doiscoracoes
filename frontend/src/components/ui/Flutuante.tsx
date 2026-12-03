import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '@/lib/cx';

interface Posicao {
  top: number;
  left: number;
  width: number;
  acima: boolean;
}

const MARGEM = 8;

/**
 * Painel flutuante preso a um elemento (listas suspensas, calendário, sugestões), com o tema do
 * sistema. Fica num portal acima de tudo, inclusive de modais, para não ser cortado por áreas que
 * rolam; abre embaixo e vira para cima quando não cabe. Fecha ao tocar fora; acompanha a rolagem.
 */
export function Flutuante({
  ancora,
  aberto,
  onFechar,
  children,
  largura = 'ancora',
  className,
}: {
  ancora: RefObject<HTMLElement | null>;
  aberto: boolean;
  onFechar: () => void;
  children: ReactNode;
  /** 'ancora': mesma largura do campo; número: largura mínima em px. */
  largura?: 'ancora' | number;
  className?: string;
}) {
  const painel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Posicao | null>(null);
  const fechar = useRef(onFechar);
  useEffect(() => {
    fechar.current = onFechar;
  });

  useLayoutEffect(() => {
    // Fechado, nada a medir; ao reabrir, a posição é medida de novo antes de desenhar.
    if (!aberto) return;
    const medir = () => {
      const a = ancora.current?.getBoundingClientRect();
      if (!a) return;
      const altura = painel.current?.offsetHeight ?? 0;
      const w = largura === 'ancora' ? a.width : Math.max(largura, a.width);
      const abaixo = window.innerHeight - a.bottom - MARGEM;
      const acima = altura > abaixo && a.top - MARGEM > abaixo;
      const left = Math.min(Math.max(MARGEM, a.left), window.innerWidth - w - MARGEM);
      setPos({ top: acima ? a.top - 6 : a.bottom + 6, left, width: w, acima });
    };
    medir();
    // Mede de novo depois de desenhar: a altura real decide se vira para cima.
    const raf = requestAnimationFrame(medir);
    window.addEventListener('resize', medir);
    window.addEventListener('scroll', medir, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', medir);
      window.removeEventListener('scroll', medir, true);
    };
  }, [aberto, ancora, largura]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (painel.current?.contains(alvo) || ancora.current?.contains(alvo)) return;
      fechar.current();
    };
    document.addEventListener('pointerdown', fora, true);
    return () => document.removeEventListener('pointerdown', fora, true);
  }, [aberto, ancora]);

  if (!aberto) return null;
  return createPortal(
    <div
      ref={painel}
      style={pos ? { top: pos.top, left: pos.left, width: pos.width } : { top: -9999, left: -9999 }}
      className={cx(
        'fixed z-[80] animate-dc-flutuante overflow-hidden rounded-14 border border-line bg-surface shadow-pop motion-reduce:animate-none',
        pos?.acima && '-translate-y-full',
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  );
}
