import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { StaffUser } from '@/domain/user';
import { STAFF } from '@/mocks/staff';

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
const KEY = 'dc.demo.userId';

function readStored(): StaffUser | null {
  try {
    const id = window.sessionStorage.getItem(KEY);
    return STAFF.find((s) => s.id === id) ?? null;
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(readStored);

  const signIn = useCallback((u: StaffUser) => {
    setUser(u);
    try {
      window.sessionStorage.setItem(KEY, u.id);
    } catch {
      /* armazenamento indisponível: a sessão vale só nesta página */
    }
  }, []);

  const signOut = useCallback(() => {
    setUser(null);
    try {
      window.sessionStorage.removeItem(KEY);
    } catch {
      /* ignorado */
    }
  }, []);

  const api = useMemo(() => ({ user, signIn, signOut }), [user, signIn, signOut]);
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
