import { useEffect, useRef, useState } from 'react';

const reduzir = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * GRF-001: o número conta até o valor ao abrir e ao trocar de período (`chave`), em ~0,8 s, com
 * a curva assentando no fim. Atualização do mesmo período anda do valor de antes ao novo. Sem
 * animação para quem pediu menos movimento.
 */
function useContagem(valor: number, chave: string, duracao = 800): number {
  const [mostrado, setMostrado] = useState(() => (reduzir() ? valor : 0));
  const atual = useRef(mostrado);
  const chaveAntes = useRef<string | null>(null);
  useEffect(() => {
    if (reduzir()) return;
    const de = chaveAntes.current === chave ? atual.current : 0;
    chaveAntes.current = chave;
    let quadro = 0;
    const inicio = performance.now();
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      const v = de + (valor - de) * (1 - Math.pow(1 - t, 3));
      atual.current = v;
      setMostrado(v);
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor, chave, duracao]);
  return reduzir() ? valor : mostrado;
}

/** O número formatado, contando. Leitores de tela recebem o valor final direto. */
export function Contagem({ valor, chave, formato }: { valor: number; chave: string; formato: (v: number) => string }) {
  const v = useContagem(valor, chave);
  return (
    <>
      <span aria-hidden>{formato(v)}</span>
      <span className="sr-only">{formato(valor)}</span>
    </>
  );
}
