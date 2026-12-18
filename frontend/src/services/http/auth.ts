import type { AuthService, ChangePinResult, PinResult } from '../contracts/auth';
import type { ProfileId } from '@/domain/access';
import { HOME_BY_PROFILE } from '@/domain/access';
import type { StaffUser } from '@/domain/user';
import type { AvatarTone } from '@/components/ui';
import { iniciaisDe, type PermissaoId } from '@/domain/equipe';
import { ApiError, api, tokenStore } from './client';

/** Pessoa como o backend devolve (`backend/src/acesso`). */
interface PessoaApi {
  id: string;
  nome: string;
  apelido: string | null;
  cargo: string;
  perfil: ProfileId;
  escala?: unknown;
  entregaSimultanea?: boolean;
  telaInicial?: 'mesas' | 'pedidos' | null;
  /** Só vem depois de entrar. */
  permissoes?: PermissaoId[];
  foto?: string | null;
}

const TOM: Record<ProfileId, AvatarTone> = {
  proprietario: 'wine',
  gerente: 'gold',
  caixa: 'green',
  atendente: 'blue',
  entregador: 'neutral',
};

const TELA: Record<'mesas' | 'pedidos', { path: string; label: string }> = {
  mesas: { path: '/mesas', label: 'Mesas' },
  pedidos: { path: '/pedidos', label: 'Pedidos' },
};

export function toStaffUser(p: PessoaApi): StaffUser {
  const nome = p.apelido ?? p.nome;
  const tela = p.telaInicial ? TELA[p.telaInicial] : HOME_BY_PROFILE[p.perfil];
  return {
    id: p.id,
    initials: iniciaisDe(p.nome),
    name: nome,
    roleLabel: p.cargo,
    profile: p.perfil,
    ...(p.escala && typeof p.escala === 'object' ? { escalaAtiva: true, entregaSimultanea: !!p.entregaSimultanea } : {}),
    avatar: TOM[p.perfil],
    homeLabel: tela.label,
    homePath: tela.path,
    ...(p.permissoes && { permissoes: p.permissoes }),
    ...(p.foto && { foto: p.foto }),
  };
}

const NOME_OU_CODIGO = 'Nome ou código incorreto. Confira e tente de novo.';

const semConexao = (e: unknown) => (e instanceof ApiError ? e.message : 'Não foi possível falar com o servidor.');

/** Token da entrada recém-conferida; vira a sessão do aparelho em startSession. */
let pendente: string | null = null;

export const httpAuth: AuthService = {
  demo: false,
  async telaDeEntrada() {
    return api<{ foraDaRede: boolean; semCadastro: boolean }>('GET', '/acesso/tela', undefined, null);
  },
  async verifyPin(nome, pin): Promise<PinResult> {
    try {
      const r = await api<{ token: string; pessoa: PessoaApi; trocaPinObrigatoria: boolean }>(
        'POST',
        '/acesso/entrar',
        { nome, pin },
        null,
      );
      pendente = r.token;
      return { ok: true, user: toStaffUser(r.pessoa), mustChangePin: r.trocaPinObrigatoria };
    } catch (e) {
      if (e instanceof ApiError && e.codigo === 'bloqueado') return { ok: false, reason: 'bloqueado', message: e.message };
      if (e instanceof ApiError && e.codigo === 'fora_do_restaurante') return { ok: false, reason: 'fora_do_restaurante', message: e.message };
      if (e instanceof ApiError && e.codigo === 'codigo_errado') return { ok: false, reason: 'codigo_errado', message: NOME_OU_CODIGO };
      return { ok: false, reason: 'indisponivel', message: semConexao(e) };
    }
  },
  async changePin(current, next): Promise<ChangePinResult> {
    try {
      await api('POST', '/acesso/trocar-pin', { pinAtual: current, pinNovo: next }, pendente ?? tokenStore.get());
      return { ok: true };
    } catch (e) {
      if (e instanceof ApiError && (e.codigo === 'codigo_errado' || e.codigo === 'pin_fraco' || e.codigo === 'pin_repetido')) {
        return { ok: false, reason: e.codigo, message: e.message };
      }
      return { ok: false, reason: 'indisponivel', message: semConexao(e) };
    }
  },
  async restoreSession(atual) {
    if (!tokenStore.get()) return null;
    try {
      const r = await api<{ pessoa: PessoaApi; trocaPinObrigatoria: boolean }>('GET', '/acesso/eu');
      // Saiu no meio da troca do PIN provisório: entra de novo pelo começo.
      if (r.trocaPinObrigatoria) {
        await this.endSession();
        return null;
      }
      return toStaffUser(r.pessoa);
    } catch (e) {
      if (atual && (!(e instanceof ApiError) || e.status === 0 || e.status >= 500)) return atual;
      tokenStore.set(null);
      return null;
    }
  },
  async autorizarModoPdv(nome, pin, ligar) {
    try {
      return await api<{ autorizadoPor: string }>('POST', '/aparelho/modo-pdv', { nome, pin, ligar });
    } catch (e) {
      if (e instanceof ApiError && e.codigo === 'codigo_errado') throw new Error(NOME_OU_CODIGO, { cause: e });
      throw new Error(e instanceof ApiError ? e.message : semConexao(e), { cause: e });
    }
  },
  async startSession() {
    if (pendente) tokenStore.set(pendente);
    pendente = null;
  },
  async endSession() {
    const token = pendente ?? tokenStore.get();
    pendente = null;
    tokenStore.set(null);
    if (token) await api('POST', '/acesso/sair', undefined, token).catch(() => undefined);
  },
};
