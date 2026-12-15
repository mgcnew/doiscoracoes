import { useSyncExternalStore } from 'react';
import { siteOficial, type OpcoesWindows } from './windows';
import { inicioNoPdv } from '@/domain/pdv';
import { perfilValido, type Bobina, type Modelo, type Perfil } from './perfisImpressao';

/**
 * INT-005: escolhas deste aparelho, que valem para qualquer pessoa que entrar nele (não acompanham
 * a pessoa). Sem escolha, bobina de 80 mm (a Celark) e modo normal.
 */
export type { Bobina };
/** INT-006: pelo navegador (a Celark do caixa) ou direto pelo RawBT (o PDV Android, sem janela). */
export type ComoImprimir = 'navegador' | 'rawbt' | 'usb' | 'windows';
export const usbLocal = import.meta.env.DEV && import.meta.env.VITE_CELARK === '1' &&
  typeof window !== 'undefined' && ['127.0.0.1', 'localhost', '[::1]'].includes(window.location?.hostname);

export interface PreferenciasDoAparelho {
  rawModelo?: Modelo;
  rawPerfis?: Partial<Record<Modelo, Perfil>>;
  windows?: OpcoesWindows;
  bobina: Bobina;
  impressao: ComoImprimir;
  /** Modo PDV: tela de toque de tablet, com alvos e textos maiores. */
  modoPdv: boolean;
}

const CHAVE = 'dc.aparelho';
export const appAndroid = typeof navigator !== 'undefined' && /DoisCoracoesAndroid\//.test(navigator.userAgent);
const PADRAO: PreferenciasDoAparelho = { bobina: appAndroid ? '58' : '80', impressao: appAndroid ? 'rawbt' : usbLocal ? 'usb' : 'navegador', modoPdv: false };

function ler(): PreferenciasDoAparelho {
  try {
    // Antes da Celark, até mudar a largura gravava "navegador" automaticamente.
    const v = JSON.parse(window.localStorage.getItem(CHAVE) ?? 'null') as
      (Partial<PreferenciasDoAparelho> & { navegadorManual?: boolean }) | null;
    const w = v?.windows;
    const windows = siteOficial && w && typeof w.fila === 'string' && typeof w.cozinha === 'string' &&
      [1, 2, 3].includes(w.vias) && typeof w.corte === 'boolean' ? w : undefined;
    const impressao = windows && v?.impressao === 'windows' ? 'windows' : v?.impressao === 'rawbt' ? 'rawbt'
      : v?.impressao === 'navegador' && v.navegadorManual ? 'navegador' : PADRAO.impressao;
    const rawModelo = v?.rawModelo;
    const raw = rawModelo && perfilValido(v.rawPerfis?.[rawModelo]) ? { rawModelo, rawPerfis: v.rawPerfis } : {};
    const bobina = v?.bobina === '58' || v?.bobina === '80' ? v.bobina : PADRAO.bobina;
    return { bobina, impressao, modoPdv: v?.modoPdv === true, windows, ...raw };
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
    window.localStorage.setItem(CHAVE, JSON.stringify({
      ...atual, navegadorManual: (usbLocal || appAndroid) && atual.impressao === 'navegador',
    }));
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
