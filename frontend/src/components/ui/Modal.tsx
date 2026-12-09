import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '@/lib/cx';
import { Icon } from './Icon';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Largura máxima no desktop. No celular vira folha inferior. */
  width?: number;
  /**
   * "sheet" força folha inferior em qualquer tamanho; "dialog" sempre centralizado;
   * "drawer" é o painel lateral dos cadastros (tela cheia no celular).
   */
  variant?: 'auto' | 'sheet' | 'dialog' | 'drawer';
  hideClose?: boolean;
  /** Quem fecha por conta própria (ex.: "Adicionar") liga isto antes, para a saída animar. */
  fechando?: boolean;
}

/** Duração da saída: o `onClose` vem depois, com a janela já fora da tela. */
export const SAIDA_DA_JANELA_MS = 200;

/**
 * Janela de confirmação/edição. No celular (< 640 px) abre como folha
 * inferior com alça; no tablet/desktop, centralizada. Nunca ultrapassa a
 * altura da tela: o conteúdo rola por dentro.
 */
export function Modal({ open, onClose, title, subtitle, children, footer, width = 480, variant = 'auto', hideClose, fechando }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Fechar pelo X, pelo fundo ou pelo Esc: anima a saída e só então avisa quem abriu.
  const [saindo, setSaindo] = useState(false);
  const fechar = () => {
    if (saindo) return;
    setSaindo(true);
    setTimeout(() => {
      onClose();
      // Se quem abriu decidir manter a janela (ex.: pede confirmação), ela volta a aparecer.
      setSaindo(false);
    }, SAIDA_DA_JANELA_MS);
  };
  const onCloseRef = useRef(fechar);
  useEffect(() => {
    onCloseRef.current = fechar;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    // UX-73: o painel lateral (ficha) só leva o foco a um campo; sem campo, foca o próprio painel,
    // para não abrir rolado até um botão lá embaixo nem deixar o Enter num botão de ação.
    const seletor = variant === 'drawer' ? 'input, select, textarea' : 'input, select, textarea, button:not([data-close]), [href]';
    const focusable = panel?.querySelector<HTMLElement>(seletor);
    (focusable ?? panel)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
      // Ctrl+Enter confirma: aciona o botão principal da janela, se houver um só disponível.
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && panel) {
        const principais = Array.from(panel.querySelectorAll<HTMLButtonElement>('button[data-variant="primary"]:not(:disabled)'));
        if (principais.length === 1) {
          e.preventDefault();
          principais[0]?.click();
        }
      }
      if (e.key === 'Tab' && panel) {
        const items = Array.from(
          panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'),
        );
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    // Trava a rolagem da página por trás. A barra some, e um recuo da largura dela segura a
    // página no lugar; o escurecido da janela cobre a tela inteira, até a borda.
    const raiz = document.documentElement;
    const { overflow, paddingRight } = raiz.style;
    const barra = window.innerWidth - raiz.clientWidth;
    raiz.style.overflow = 'hidden';
    if (barra > 0) raiz.style.paddingRight = `${barra}px`;
    return () => {
      document.removeEventListener('keydown', onKey);
      raiz.style.overflow = overflow;
      raiz.style.paddingRight = paddingRight;
      previous?.focus();
    };
  }, [open, variant]);

  if (!open) return null;

  const sheet = variant === 'sheet';
  const dialog = variant === 'dialog';
  const drawer = variant === 'drawer';
  const sai = saindo || fechando;
  // Folha sobe de baixo; painel de cadastro vem do lado; janela centralizada com leve zoom.
  const animacao = sheet
    ? sai ? 'animate-dc-folha-sai' : 'animate-dc-folha-entra'
    : drawer
      ? sai ? 'animate-dc-lado-sai' : 'animate-dc-lado-entra'
      : dialog
        ? sai ? 'animate-dc-janela-sai' : 'animate-dc-janela-entra'
        : sai ? 'animate-dc-folha-sai sm:animate-dc-janela-sai' : 'animate-dc-folha-entra sm:animate-dc-janela-entra';

  return createPortal(
    <div
      className={cx(
        'fixed inset-0 z-50 flex bg-[rgba(34,27,27,.45)]',
        sai ? 'animate-dc-fundo-sai' : 'animate-dc-fundo-entra',
        sheet ? 'items-end' : dialog ? 'items-center justify-center p-4' : drawer ? 'justify-end' : 'items-end sm:items-center sm:justify-center sm:p-4',
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) fechar();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={{ maxWidth: sheet ? undefined : width }}
        className={cx(
          'flex w-full flex-col bg-surface shadow-[0_20px_48px_rgba(34,27,27,.28)] outline-none',
          animacao,
          drawer ? 'h-dvh sm:rounded-l-20' : 'max-h-[92dvh]',
          sheet ? 'rounded-t-22' : dialog ? 'rounded-18' : drawer ? '' : 'rounded-t-22 sm:rounded-18',
        )}
      >
        {!dialog && !drawer && (
          <span aria-hidden className={cx('mt-2.5 h-1 w-10 self-center rounded-full bg-field', !sheet && 'sm:hidden')} />
        )}
        <div className="flex items-start gap-3 px-[22px] pt-4 sm:pt-[22px]">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 id={titleId} className="m-0 font-display text-20 font-semibold sm:text-22">
              {title}
            </h2>
            {subtitle && <div className="text-14 text-body">{subtitle}</div>}
          </div>
          {!hideClose && (
            <button
              type="button"
              data-close
              aria-label="Fechar"
              onClick={fechar}
              className="-mt-1 -mr-2 flex size-11 flex-none items-center justify-center rounded-12 border-0 bg-transparent text-ink hover:bg-hover"
            >
              <Icon name="fechar" size={20} />
            </button>
          )}
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-[22px] pt-3.5 pb-[22px]">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2.5 border-t border-line-2 px-[22px] pt-3.5 pb-[max(22px,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Linha "rótulo ... valor" usada nas confirmações. */
export function SummaryRow({ label, value, strong, className }: { label: ReactNode; value: ReactNode; strong?: boolean; className?: string }) {
  return (
    <div className={cx('flex justify-between gap-2 text-14', className)}>
      <span className={strong ? 'font-semibold' : 'text-body'}>{label}</span>
      <strong className={strong ? 'font-bold' : 'font-semibold'}>{value}</strong>
    </div>
  );
}
