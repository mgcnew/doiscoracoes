import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Para listas que rolam sem barra visível: diz se há conteúdo escondido acima ou abaixo,
 * para a tela mostrar um esmaecido nas bordas. Reavalia ao rolar e ao mudar de tamanho.
 */
export function useScrollFades<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [fades, setFades] = useState({ acima: false, abaixo: false });

  const medir = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const acima = el.scrollTop > 2;
    const abaixo = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setFades((f) => (f.acima === acima && f.abaixo === abaixo ? f : { acima, abaixo }));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    medir();
    el.addEventListener('scroll', medir, { passive: true });
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    for (const filho of Array.from(el.children)) obs.observe(filho);
    return () => {
      el.removeEventListener('scroll', medir);
      obs.disconnect();
    };
  }, [medir]);

  return { ref, ...fades };
}
