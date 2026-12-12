import type { AuthService } from '../contracts/auth';
import { STAFF } from '@/mocks/staff';
import { chaveDeBusca } from '@/lib/busca';

const KEY = 'dc.demo.userId';

/**
 * SIMULADO: qualquer código de 4 números entra, exceto "0000",
 * que reproduz o estado de erro do design. Não há verificação real.
 * A "sessão" é só o id da pessoa escolhida, guardado no sessionStorage.
 */
export const mockAuth: AuthService = {
  demo: true,
  async telaDeEntrada() {
    return { foraDaRede: false, semCadastro: false };
  },
  async verifyPin(nome, pin) {
    const user = STAFF.find((s) => chaveDeBusca(s.name) === chaveDeBusca(nome));
    if (!user || pin.length !== 4 || pin === '0000') return { ok: false, reason: 'codigo_errado', message: 'Nome ou código incorreto. Confira e tente de novo.' };
    return { ok: true, user, mustChangePin: false };
  },
  // Protótipo: qualquer código de proprietário entra, exceto 0000.
  async autorizarModoPdv(nome, pin) {
    const p = STAFF.find((s) => chaveDeBusca(s.name) === chaveDeBusca(nome));
    if (!p || pin.length !== 4 || pin === '0000') throw new Error('Nome ou código incorreto. Confira e tente de novo.');
    if (p.profile !== 'proprietario') throw new Error('Só um proprietário autoriza o modo PDV');
    return { autorizadoPor: p.name };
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
