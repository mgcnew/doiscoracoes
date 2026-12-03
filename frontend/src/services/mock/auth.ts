import type { AuthService } from '../contracts/auth';
import { STAFF } from '@/mocks/staff';

const KEY = 'dc.demo.userId';

/**
 * SIMULADO: qualquer código de 4 números entra, exceto "0000",
 * que reproduz o estado de erro do design. Não há verificação real.
 * A "sessão" é só o id da pessoa escolhida, guardado no sessionStorage.
 */
export const mockAuth: AuthService = {
  demo: true,
  async listStaff() {
    return { staff: STAFF, foraDaRede: false };
  },
  async verifyPin(quem, pin) {
    const user = STAFF.find((s) => ('id' in quem ? s.id === quem.id : s.name.toLowerCase() === quem.nome.trim().toLowerCase()));
    if (!user || pin.length !== 4 || pin === '0000') return { ok: false, reason: 'codigo_errado', message: 'Código errado. Tente de novo.' };
    return { ok: true, user, mustChangePin: false };
  },
  async changePin() {
    return { ok: true };
  },
  async restoreSession() {
    try {
      const id = window.sessionStorage.getItem(KEY);
      return STAFF.find((s) => s.id === id) ?? null;
    } catch {
      return null;
    }
  },
  async startSession(user) {
    try {
      window.sessionStorage.setItem(KEY, user.id);
    } catch {
      /* armazenamento indisponível: a sessão vale só nesta página */
    }
  },
  async endSession() {
    try {
      window.sessionStorage.removeItem(KEY);
    } catch {
      /* ignorado */
    }
  },
};
