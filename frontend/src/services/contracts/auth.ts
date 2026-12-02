import type { StaffUser } from '@/domain/user';

export type PinResult =
  | { ok: true; user: StaffUser; /** PIN provisório: trocar antes de continuar (D-11). */ mustChangePin: boolean }
  | { ok: false; reason: 'codigo_errado' | 'bloqueado' | 'indisponivel'; message: string };

export type ChangePinResult =
  | { ok: true }
  | { ok: false; reason: 'codigo_errado' | 'pin_fraco' | 'pin_repetido' | 'indisponivel'; message: string };

/**
 * Acesso por pessoa + código de 4 números.
 * Com a API (`services/http/auth.ts`), o PIN é conferido no backend, com limite de
 * tentativas e sessão. O simulado (`services/mock/auth.ts`) não protege nada.
 */
export interface AuthService {
  /** true no simulado: a tela avisa que qualquer código entra. */
  readonly demo: boolean;
  listStaff(): Promise<StaffUser[]>;
  verifyPin(userId: string, pin: string): Promise<PinResult>;
  /** Troca o PIN da pessoa que acabou de entrar. */
  changePin(current: string, next: string): Promise<ChangePinResult>;
  /** Pessoa da sessão em andamento neste aparelho, se houver. */
  restoreSession(): Promise<StaffUser | null>;
  startSession(user: StaffUser): Promise<void>;
  endSession(): Promise<void>;
}
