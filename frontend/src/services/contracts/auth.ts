import type { StaffUser } from '@/domain/user';

export type PinResult =
  | { ok: true; user: StaffUser; /** PIN provisório: trocar antes de continuar (D-11). */ mustChangePin: boolean }
  | { ok: false; reason: 'codigo_errado' | 'bloqueado' | 'fora_do_restaurante' | 'indisponivel'; message: string };

export type ChangePinResult =
  | { ok: true }
  | { ok: false; reason: 'codigo_errado' | 'pin_fraco' | 'pin_repetido' | 'indisponivel'; message: string };

/**
 * Acesso por nome (ou apelido) digitado + código de 4 números (EST-11): a tela não lista a equipe.
 * Com a API (`services/http/auth.ts`), o PIN é conferido no backend, com limite de
 * tentativas e sessão. O simulado (`services/mock/auth.ts`) não protege nada.
 */
export interface AuthService {
  /** true no simulado: a tela avisa que qualquer código entra. */
  readonly demo: boolean;
  /** O que a tela de entrada precisa saber, sem nenhum nome: fora da rede (EST-10) e instalação vazia. */
  telaDeEntrada(): Promise<{ foraDaRede: boolean; semCadastro: boolean }>;
  /** Nome inexistente e código errado dão a mesma resposta, para não revelar quem tem acesso. */
  verifyPin(nome: string, pin: string): Promise<PinResult>;
  /** Troca o PIN da pessoa que acabou de entrar. */
  changePin(current: string, next: string): Promise<ChangePinResult>;
  /** Pessoa da sessão em andamento neste aparelho, se houver. */
  restoreSession(atual?: StaffUser): Promise<StaffUser | null>;
  startSession(user: StaffUser): Promise<void>;
  endSession(): Promise<void>;
  /**
   * INT-005 (d): um proprietário autoriza, com nome e código, ligar ou desligar o modo PDV deste
   * aparelho, sem trocar quem está nele. Erro chega como Error com a mensagem para a tela.
   */
  autorizarModoPdv(nome: string, pin: string, ligar: boolean): Promise<{ autorizadoPor: string }>;
}
