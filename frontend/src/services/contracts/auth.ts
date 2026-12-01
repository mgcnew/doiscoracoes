import type { StaffUser } from '@/domain/user';

export type PinResult = { ok: true; user: StaffUser } | { ok: false; reason: 'codigo_errado' };

/**
 * Acesso por pessoa + código de 4 números.
 * A implementação real deve validar no backend, com limite de tentativas
 * e sessão assinada. Nada aqui é segurança.
 */
export interface AuthService {
  listStaff(): Promise<StaffUser[]>;
  verifyPin(userId: string, pin: string): Promise<PinResult>;
  /** Pessoa da sessão em andamento neste aparelho, se houver. */
  restoreSession(): Promise<StaffUser | null>;
  startSession(user: StaffUser): Promise<void>;
  endSession(): Promise<void>;
}
