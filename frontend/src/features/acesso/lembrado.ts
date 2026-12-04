import type { AvatarTone } from '@/components/ui';

/** Quem entrou por último neste aparelho e pediu para ser lembrado (EST-11). Só o nome, nunca o código. */
export interface Lembrado {
  nome: string;
  initials: string;
  avatar: AvatarTone;
  /** FOT-001: a foto da pessoa, para a tela do código. */
  foto?: string;
}

const KEY = 'dc.login.lembrado';

export function lerLembrado(): Lembrado | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Lembrado> | null;
    return v && typeof v.nome === 'string' && v.nome ? { nome: v.nome, initials: v.initials ?? '', avatar: v.avatar ?? 'neutral', ...(typeof v.foto === 'string' && { foto: v.foto }) } : null;
  } catch {
    return null;
  }
}

export function guardarLembrado(l: Lembrado | null): void {
  try {
    if (l) window.localStorage.setItem(KEY, JSON.stringify(l));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* armazenamento indisponível: a pessoa digita o nome da próxima vez */
  }
}
