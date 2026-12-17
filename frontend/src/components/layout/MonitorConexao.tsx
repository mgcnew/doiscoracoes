import { useEffect, useState, type ReactNode } from 'react';
import { Conexao } from '@/hooks/conexao';

export function MonitorConexao({ children }: { children: ReactNode }) {
  const [online, definir] = useState(navigator.onLine);
  useEffect(() => {
    let requisicao: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const conferir = async () => {
      clearTimeout(timer);
      requisicao?.abort();
      requisicao = undefined;
      if (!navigator.onLine) return definir(false);
      const base = import.meta.env.VITE_API_URL;
      if (!base) return definir(true);
      if (document.hidden) return;
      const atual = new AbortController();
      requisicao = atual;
      const limite = setTimeout(() => atual.abort(), 6000);
      let ok = false;
      try {
        const r = await fetch(base + '/saude', { signal: atual.signal, cache: 'no-store' });
        const dados = await r.json();
        ok = r.ok && dados.status === 'ok' && dados.banco === 'ok';
      } catch {
        // O Wi-Fi pode continuar ativo mesmo sem acesso ao servidor.
      } finally {
        clearTimeout(limite);
      }
      if (atual !== requisicao) return;
      definir(ok);
      timer = setTimeout(conferir, ok ? 30000 : 5000);
    };
    void conferir();
    window.addEventListener('online', conferir);
    window.addEventListener('offline', conferir);
    document.addEventListener('visibilitychange', conferir);
    return () => {
      clearTimeout(timer);
      requisicao?.abort();
      requisicao = undefined;
      window.removeEventListener('online', conferir);
      window.removeEventListener('offline', conferir);
      document.removeEventListener('visibilitychange', conferir);
    };
  }, []);
  return (
    <Conexao.Provider value={online}>
      {!online && (
        <div role="alert" className="sticky top-14 z-30 md:top-0 flex min-h-10 items-center justify-center bg-warn-surface px-2 text-center text-13 font-semibold text-warn-ink">
          Sem conexão · envio de pedidos pausado
        </div>
      )}
      {children}
    </Conexao.Provider>
  );
}
