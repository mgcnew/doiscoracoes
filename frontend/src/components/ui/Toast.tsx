import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

interface ToastInput {
  message: string;
  /** Se informado, mostra "Desfazer" e chama esta função. */
  undo?: () => void;
  /** Rótulo alternativo do botão (ex.: "Ok"). */
  actionLabel?: string;
}

interface ToastState extends ToastInput {
  id: number;
}

interface ToastApi {
  show: (toast: ToastInput) => void;
  dismiss: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const DURATION_MS = 5000;

/**
 * Mensagem rápida (escura, no rodapé): confirma uma ação e some em
 * 5 segundos, com "Desfazer" quando possível.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const dismiss = useCallback(() => {
    window.clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback((input: ToastInput) => {
    window.clearTimeout(timer.current);
    setToast({ ...input, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    timer.current = window.setTimeout(() => setToast(null), DURATION_MS);
    return () => window.clearTimeout(timer.current);
  }, [toast]);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-[max(24px,env(safe-area-inset-bottom))] z-[60] flex justify-center md:bottom-6">
        {toast && (
          <div
            role="status"
            key={toast.id}
            className="pointer-events-auto flex w-full max-w-[520px] items-center gap-3 rounded-14 bg-ink px-4 py-3 text-white shadow-[0_8px_24px_rgba(34,27,27,.18)]"
          >
            <Icon name="ok" size={20} className="text-ok-light" />
            <span className="flex-1 text-14">{toast.message}</span>
            {toast.undo ? (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.();
                  dismiss();
                }}
                className="min-h-11 border-0 bg-transparent px-1.5 text-14 font-bold text-gold-light"
              >
                {toast.actionLabel ?? 'Desfazer'}
              </button>
            ) : (
              <button type="button" onClick={dismiss} className="min-h-11 border-0 bg-transparent px-1.5 text-14 font-bold text-gold-light">
                {toast.actionLabel ?? 'Ok'}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- hook acoplado ao provider
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast precisa estar dentro de <ToastProvider>');
  return ctx;
}
