import { useEffect } from 'react';

/**
 * AVI-001 (h): pede ao navegador para não apagar a tela enquanto o sistema estiver aberto (caixa e
 * cozinha), para nenhum aviso passar. O navegador solta o pedido quando a aba fica escondida; ao
 * voltar, pede de novo. Sem suporte no aparelho, não faz nada.
 */
export function useTelaAcesa(ativo: boolean) {
  useEffect(() => {
    if (!ativo || !('wakeLock' in navigator)) return;
    let trava: WakeLockSentinel | null = null;
    let fim = false;
    const pedir = async () => {
      if (fim || document.visibilityState !== 'visible') return;
      try {
        trava = await navigator.wakeLock.request('screen');
      } catch {
        // Bateria fraca ou o navegador recusou: a tela segue a regra do aparelho.
      }
    };
    const aoVoltar = () => void pedir();
    void pedir();
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      fim = true;
      document.removeEventListener('visibilitychange', aoVoltar);
      void trava?.release().catch(() => undefined);
    };
  }, [ativo]);
}
