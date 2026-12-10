import type { Fidelidade } from '@/domain/fidelidade';

export interface Conquista {
  chave: string;
  tipo: 'adesivo' | 'trofeu';
  id: string;
  ano?: number;
  /** Quantos deste adesivo o cliente tem contando com este (2 em diante: repetida). */
  vezes: number;
}

const VISTAS = 'dc.cardapio.conquistas.vistas';

/**
 * FID-002: o que este celular ainda não comemorou. Na primeira vez (celular sem registro),
 * comemora só o adesivo mais novo, para não abrir com uma fila de conquistas antigas.
 * Marca tudo como visto ao ler.
 */
export function novasConquistas(f: Fidelidade): Conquista[] {
  if (!f.nome) return [];
  let vistas: Set<string> | null = null;
  try {
    const salvo = window.localStorage.getItem(VISTAS);
    if (salvo) vistas = new Set(JSON.parse(salvo) as string[]);
  } catch {
    return [];
  }
  const antigos = f.adesivos.toReversed();
  const adesivos = antigos.map((a, i): Conquista => ({
    chave: `a:${a.pedido}`,
    tipo: 'adesivo',
    id: a.id,
    ...(a.ano && { ano: a.ano }),
    vezes: antigos.slice(0, i + 1).filter((x) => x.id === a.id).length,
  }));
  const trofeus = f.trofeus.filter((t) => t.conquistado).map((t): Conquista => ({ chave: `t:${t.id}`, tipo: 'trofeu', id: t.id, vezes: 1 }));
  const todas = [...adesivos, ...trofeus];
  try {
    window.localStorage.setItem(VISTAS, JSON.stringify(todas.map((c) => c.chave)));
  } catch {
    /* sem armazenamento: só não marca como visto */
  }
  if (!vistas) return adesivos.slice(-1);
  return todas.filter((c) => !vistas.has(c.chave));
}
