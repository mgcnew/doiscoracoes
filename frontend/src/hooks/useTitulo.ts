import { useEffect } from 'react';

/** UX-08: o título da aba do navegador diz em que tela se está ("Pedidos · Dois Corações"). */
export function useTitulo(titulo: string | undefined) {
  useEffect(() => {
    document.title = titulo ? `${titulo} · Dois Corações` : 'Dois Corações';
  }, [titulo]);
}
