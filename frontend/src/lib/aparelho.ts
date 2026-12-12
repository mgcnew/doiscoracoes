import { useSyncExternalStore } from 'react';
import { inicioNoPdv } from '@/domain/pdv';

/**
 * INT-005: escolhas deste aparelho, que valem para qualquer pessoa que entrar nele (não acompanham
 * a pessoa). Sem escolha, bobina de 80 mm (a Celark) e modo normal.
 */
export type Bobina = '80' | '58';

export interface PreferenciasDoAparelho {
  bobina: Bobina;
  /** Modo PDV: tela de toque de tablet, com alvos e textos maiores. */
  modoPdv: boolean;
}

const CHAVE = 'dc.aparelho';
const PADRAO: PreferenciasDoAparelho = { bobina: '80', modoPdv: false };

function ler(): PreferenciasDoAparelho {
  try {
    const v = JSON.parse(window.localStorage.getItem(CHAVE) ?? 'null') as Partial<PreferenciasDoAparelho> | null;
    return { bobina: v?.bobina === '58' ? '58' : '80', modoPdv: v?.modoPdv === true };
  } catch {
    return PADRAO;
  }
}

let atual = typeof window === 'undefined' ? PADRAO : ler();
const ouvintes = new Set<() => void>();

function aplicarNaPagina(p: PreferenciasDoAparelho) {
  if (typeof document === 'undefined') return;
  if (p.modoPdv) document.documentElement.dataset.modo = 'pdv';
  else delete document.documentElement.dataset.modo;
}
aplicarNaPagina(atual);

export function preferenciasDoAparelho(): PreferenciasDoAparelho {
  return atual;
}

/** INT-005 (c): no PDV, a tela inicial de quem entra é uma das operacionais. */
export function telaInicialNoAparelho(inicio: string): string {
  return atual.modoPdv ? inicioNoPdv(inicio) : inicio;
}

export function mudarAparelho(p: Partial<PreferenciasDoAparelho>) {
  atual = { ...atual, ...p };
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(atual));
  } catch {
    /* sem armazenamento: vale enquanto a página estiver aberta */
  }
  aplicarNaPagina(atual);
  ouvintes.forEach((f) => f());
}

function assinar(f: () => void) {
  ouvintes.add(f);
  // Outra aba do mesmo aparelho mudou: acompanha.
  const deOutraAba = (e: StorageEvent) => {
    if (e.key !== CHAVE) return;
    atual = ler();
    aplicarNaPagina(atual);
    f();
  };
  window.addEventListener('storage', deOutraAba);
  return () => {
    ouvintes.delete(f);
    window.removeEventListener('storage', deOutraAba);
  };
}

export function usePreferenciasDoAparelho(): PreferenciasDoAparelho {
  return useSyncExternalStore(assinar, preferenciasDoAparelho, () => PADRAO);
}
