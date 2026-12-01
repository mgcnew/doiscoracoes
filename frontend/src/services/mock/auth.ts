import type { AuthService } from '../contracts/auth';
import { STAFF } from '@/mocks/staff';

/**
 * SIMULADO: qualquer código de 4 números entra, exceto "0000",
 * que reproduz o estado de erro do design. Não há verificação real.
 */
export const mockAuth: AuthService = {
  async listStaff() {
    return STAFF;
  },
  async verifyPin(userId, pin) {
    const user = STAFF.find((s) => s.id === userId);
    if (!user || pin.length !== 4 || pin === '0000') return { ok: false, reason: 'codigo_errado' };
    return { ok: true, user };
  },
};
