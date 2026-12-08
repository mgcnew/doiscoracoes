import { useSyncExternalStore } from 'react';
import type { AvisoEquipe } from '@/domain/avisos';

/**
 * AVI-001: o que a central de avisos tem agora, para o sino, o menu e o título da aba lerem.
 * `pendentes`: avisos esperando alguém (fixos sem "Vi" e os das mesas). `recentes`: os do dia
 * neste aparelho, inclusive os que já sumiram da tela (o "pronto" some em 15 segundos).
 */
interface Estado {
  pendentes: number;
  recentes: Array<AvisoEquipe & { em: number }>;
}

let estado: Estado = { pendentes: 0, recentes: [] };
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((o) => o());

export const avisosStore = {
  get: () => estado,
  subscribe(o: () => void) {
    ouvintes.add(o);
    return () => ouvintes.delete(o);
  },
  definirPendentes(n: number) {
    if (n === estado.pendentes) return;
    estado = { ...estado, pendentes: n };
    avisar();
  },
  registrar(a: AvisoEquipe) {
    if (estado.recentes.some((r) => r.id === a.id)) return;
    const hoje = new Date().toDateString();
    const recentes = [{ ...a, em: Date.now() }, ...estado.recentes.filter((r) => new Date(r.em).toDateString() === hoje)].slice(0, 30);
    estado = { ...estado, recentes };
    avisar();
  },
};

export const useAvisos = () => useSyncExternalStore(avisosStore.subscribe, avisosStore.get);

/** "Vi": guardado neste aparelho, por um dia (o aviso some daqui, não para os colegas). */
const VISTOS = 'dc.avisos.vistos';
export function lerVistos(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(VISTOS) ?? '{}') as Record<string, number>;
    const limite = Date.now() - 24 * 60 * 60 * 1000;
    return Object.fromEntries(Object.entries(v).filter(([, t]) => t > limite));
  } catch {
    return {};
  }
}
export function marcarVisto(id: string): void {
  try {
    localStorage.setItem(VISTOS, JSON.stringify({ ...lerVistos(), [id]: Date.now() }));
  } catch {
    // Sem armazenamento: vale até recarregar.
  }
}
