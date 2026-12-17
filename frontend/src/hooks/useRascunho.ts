import { useLayoutEffect, useRef, useState } from 'react';

const prefixo = 'dc.rascunho.v1.';
const validade = 12 * 60 * 60 * 1000;
type Salvo<T> = { hora: number; pendente: boolean; dados: T };

export function limparRascunhos() {
  try {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith(prefixo)) sessionStorage.removeItem(k);
  } catch { /* O navegador bloqueou o armazenamento. */ }
}

function ler<T>(chave: string): Salvo<T> | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(chave) ?? 'null') as Salvo<T> | null;
    if (s?.dados && Date.now() - s.hora < validade) return s;
    if (s) sessionStorage.removeItem(chave);
  } catch { /* A tela continua disponível mesmo sem armazenamento. */ }
  return null;
}

// O formulário deve ser remontado quando mudar o usuário ou o destino do pedido.
export function useRascunho<T>(id: string, dados: T | null) {
  const chave = prefixo + id;
  const [anterior, setAnterior] = useState(() => ler<T>(chave));
  const [falha, setFalha] = useState(false);
  const [incerto, setIncerto] = useState(false);
  const enviando = useRef(false);
  const gravar = (pendente: boolean) => {
    try {
      if (dados) sessionStorage.setItem(chave, JSON.stringify({ dados, hora: Date.now(), pendente }));
      else sessionStorage.removeItem(chave);
      setFalha(false);
    } catch { setFalha(true); }
  };
  const conteudo = JSON.stringify(dados);
  useLayoutEffect(() => {
    if (!anterior && !enviando.current) gravar(incerto);
    // A comparação do conteúdo evita regravar a cada atualização do quadro de pedidos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, conteudo, anterior, incerto]);
  return {
    anterior, falha, incerto,
    retomar() { setIncerto(!!anterior?.pendente); setAnterior(null); },
    descartar() { setAnterior(null); setIncerto(false); },
    conferir() { setIncerto(false); },
    iniciar() {
      if (enviando.current || anterior || incerto) return false;
      enviando.current = true;
      gravar(true);
      return true;
    },
    concluir() {
      enviando.current = false;
      try { sessionStorage.removeItem(chave); } catch { setFalha(true); }
    },
    falhou(e: unknown) {
      enviando.current = false;
      const status = (e as { status?: number } | null)?.status;
      const duvida = !status || status >= 500 || status === 408;
      setIncerto(duvida);
      if (!duvida) gravar(false);
    },
  };
}
