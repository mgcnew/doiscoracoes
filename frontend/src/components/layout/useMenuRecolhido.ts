import { useCallback, useState } from 'react';

const CHAVE = 'dc.menu.recolhido';

/** Menu lateral recolhido (só ícones) nas telas grandes. Guardado neste aparelho. */
export function useMenuRecolhido() {
  const [recolhido, setRecolhido] = useState(() => {
    try {
      return window.localStorage.getItem(CHAVE) === '1';
    } catch {
      return false;
    }
  });
  const alternar = useCallback(() => {
    setRecolhido((r) => {
      try {
        window.localStorage.setItem(CHAVE, r ? '0' : '1');
      } catch {
        /* sem armazenamento: vale até recarregar */
      }
      return !r;
    });
  }, []);
  return { recolhido, alternar };
}
