import { useEffect, useState } from 'react';

/** Hora atual, atualizada a cada 30 s (cabeçalhos do Quadro e da Cozinha). */
export function useAgora(): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return agora;
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', ...o });

/** "20h40" */
export const horaCurta = (d: Date) => fmt({ hour: '2-digit', minute: '2-digit' }).format(d).replace(':', 'h');

/** "Sábado, 28/11, 20h40" */
export function diaEHora(d: Date): string {
  const dia = fmt({ weekday: 'long' }).format(d);
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)}, ${fmt({ day: '2-digit', month: '2-digit' }).format(d)}, ${horaCurta(d)}`;
}
