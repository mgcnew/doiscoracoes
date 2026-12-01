import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { StaffUser } from '@/domain/user';
import { services } from '@/services';

/**
 * Sessão SIMULADA do protótipo: guarda só qual pessoa da equipe foi escolhida,
 * para adaptar menu e tela inicial ao perfil. Não é autenticação.
 */
interface SessionApi {
  user: StaffUser | null;
  signIn: (user: StaffUser) => void;
  signOut: () => void;
}

const SessionContext = createContext<SessionApi | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [restored, setRestored] = useState(false);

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

  const signIn = useCallback((u: StaffUser) => {
    setUser(u);
    void services.auth.startSession(u);
  }, []);

  const signOut = useCallback(() => {
    setUser(null);
    void services.auth.endSession();
  }, []);

  const api = useMemo(() => ({ user, signIn, signOut }), [user, signIn, signOut]);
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
