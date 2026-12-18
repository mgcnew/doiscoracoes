import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { StaffUser } from '@/domain/user';
import { services } from '@/services';
import { SESSAO_ENCERRADA } from '@/services/http/client';
import { limparRascunhos } from '@/hooks/useRascunho';
import { preCarregar } from './preCarga';
import { soltarAoSair } from '@/lib/notificacoes';

/**
 * Pessoa que está usando o aparelho, para adaptar menu e tela inicial ao perfil.
 * Com a API, a sessão é do backend (`services/http/auth.ts`); no simulado, não é autenticação.
 */
interface SessionApi {
  user: StaffUser | null;
  signIn: (user: StaffUser) => void;
  signOut: () => void;
  /** Muda dados da pessoa que já entrou (ex.: a foto nova), sem abrir outra sessão. */
  atualizar: (mudanca: Partial<StaffUser>) => void;
  /** Por que a sessão caiu sozinha (ex.: fora da rede do restaurante); a tela de entrada mostra. */
  aviso: string | null;
}

const SessionContext = createContext<SessionApi | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [restored, setRestored] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void services.auth.restoreSession().then((u) => {
      if (!alive) return;
      setUser(u);
      setRestored(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Ao voltar para o aparelho, relê a sessão: permissões mudadas por um proprietário
  // aparecem no menu, e uma sessão encerrada (desativação, código novo) leva à entrada.
  useEffect(() => {
    if (!restored || !user) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      void services.auth.restoreSession(user).then(novo => {
        setUser(atual => atual === user ? novo : atual);
      });
    };
    const timer = user.escalaAtiva ? window.setInterval(onVisible, 30000) : undefined;
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [restored, user]);

  // A API recusou a sessão em uso (EST-10, ou sessão encerrada): volta para a entrada com o motivo.
  useEffect(() => {
    const onEncerrada = (e: Event) => {
      setAviso((e as CustomEvent<string>).detail);
      setUser(null);
      void services.auth.endSession();
    };
    window.addEventListener(SESSAO_ENCERRADA, onEncerrada);
    return () => window.removeEventListener(SESSAO_ENCERRADA, onEncerrada);
  }, []);

  // Com a pessoa conhecida, a tela inicial dela já começa a baixar.
  useEffect(() => {
    if (user) preCarregar(user.profile);
  }, [user]);

  const signIn = useCallback((u: StaffUser) => {
    setAviso(null);
    setUser(u);
    void services.auth.startSession(u);
  }, []);

  const signOut = useCallback(() => {
    limparRascunhos();
    setUser(null);
    // AVI-001 (g): o aparelho para de receber os avisos de quem saiu (antes de encerrar a sessão).
    void soltarAoSair().finally(() => void services.auth.endSession());
  }, []);

  const atualizar = useCallback((m: Partial<StaffUser>) => setUser((u) => (u ? { ...u, ...m } : u)), []);

  const api = useMemo(() => ({ user, signIn, signOut, atualizar, aviso }), [user, signIn, signOut, atualizar, aviso]);
  // Até saber se há sessão, não desenha as rotas: evita mandar para /entrar quem já entrou.
  if (!restored) return null;
  return <SessionContext.Provider value={api}>{children}</SessionContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- hook acoplado ao provider
export function useSession(): SessionApi {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession precisa estar dentro de <SessionProvider>');
  return ctx;
}

/** Usuário atual; as rotas internas garantem que existe. */
// eslint-disable-next-line react-refresh/only-export-components -- hook acoplado ao provider
export function useUser(): StaffUser {
  const { user } = useSession();
  if (!user) throw new Error('Rota interna sem usuário');
  return user;
}
