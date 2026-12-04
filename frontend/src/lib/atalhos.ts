import { useEffect, useLayoutEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';

/**
 * Atalhos de teclado do sistema. Um atalho é escrito como na tela de ajuda:
 * "F2", "/", "?", "Esc", "Ctrl+Enter". "Ctrl" também aceita a tecla Command do Mac.
 */
export type Atalho = string;

/** O foco está num campo de texto: letras e "/" são digitação, não atalho. */
export function ehDigitacao(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false;
  if (alvo.isContentEditable) return true;
  if (alvo instanceof HTMLTextAreaElement || alvo instanceof HTMLSelectElement) return true;
  return alvo instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit'].includes(alvo.type);
}

export const haJanelaAberta = () => !!document.querySelector('[aria-modal="true"]');

const NOMES: Record<string, string> = { esc: 'Escape', enter: 'Enter' };

export function casaAtalho(e: KeyboardEvent, atalho: Atalho): boolean {
  const partes = atalho.split('+');
  const tecla = partes.pop() ?? '';
  const ctrl = partes.includes('Ctrl');
  const alt = partes.includes('Alt');
  if ((e.ctrlKey || e.metaKey) !== ctrl || e.altKey !== alt) return false;
  const esperada = NOMES[tecla.toLowerCase()] ?? tecla;
  // "?" e "/" dependem do layout do teclado; compara a tecla produzida, não o Shift.
  return esperada.length === 1 ? e.key.toLowerCase() === esperada.toLowerCase() : e.key === esperada;
}

interface Opcoes {
  /** Desligado enquanto falso (ex.: sem permissão ou nada a fazer). */
  ativo?: boolean;
  /** Vale também com o foco num campo de texto. Padrão: só teclas de função e combinações com Ctrl. */
  emCampo?: boolean;
  /** Vale com uma janela aberta por cima. Padrão: não, a janela tem os próprios atalhos. */
  sobJanela?: boolean;
}

/** Liga um ou mais atalhos enquanto a tela está montada. */
export function useAtalho(atalhos: Atalho | Atalho[], acao: (e: KeyboardEvent) => void, opcoes: Opcoes = {}): void {
  const { ativo = true, sobJanela = false } = opcoes;
  const lista = Array.isArray(atalhos) ? atalhos : [atalhos];
  const chave = lista.join(' ');
  const acaoRef = useRef(acao);
  useLayoutEffect(() => {
    acaoRef.current = acao;
  });
  useEffect(() => {
    if (!ativo) return;
    const teclas = chave.split(' ');
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      const atalho = teclas.find((a) => casaAtalho(e, a));
      if (!atalho) return;
      const comando = /^F\d+$/.test(atalho) || atalho.startsWith('Ctrl+');
      if (ehDigitacao(e.target) && !(opcoes.emCampo ?? comando)) return;
      if (!sobJanela && haJanelaAberta()) return;
      e.preventDefault();
      acaoRef.current(e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chave, ativo, sobJanela, opcoes.emCampo]);
}

/** Aparelho com mouse (computador do caixa): aí vale pôr o foco na busca e mostrar as teclas. */
export const temTeclado = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches === true;

const SETAS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Setas num grupo de opções (Mesa/Balcão/Delivery, formas de pagamento, filtros): vão para a
 * opção vizinha e a escolhem, como num grupo de rádio. Use no onKeyDown do contêiner.
 */
export function setasNoGrupo(e: ReactKeyboardEvent<HTMLElement>): void {
  const passo = SETAS[e.key];
  if (!passo || e.ctrlKey || e.metaKey || e.altKey) return;
  const botoes = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>(':scope > button:not(:disabled)'));
  const i = botoes.indexOf(e.target as HTMLButtonElement);
  if (i < 0) return;
  const alvo = botoes[(i + passo + botoes.length) % botoes.length];
  e.preventDefault();
  alvo?.focus();
  alvo?.click();
}
