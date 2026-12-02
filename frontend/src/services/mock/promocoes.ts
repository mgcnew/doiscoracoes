import type { PromocoesService } from '../contracts/promocoes';
import type { Promocao } from '@/domain/produtos';
import { PROMOCOES } from '@/mocks/produtos';

/** SIMULADO: guarda na memória da aba e não muda os preços do catálogo. */
let promocoes: Promocao[] = structuredClone(PROMOCOES);
let seq = 0;

export const mockPromocoes: PromocoesService = {
  async listar() {
    return structuredClone(promocoes);
  },
  async definirEstado(id, estado) {
    promocoes = promocoes.map((p) => (p.id === id ? { ...p, estado, situacao: estado } : p));
  },
  async criar(n) {
    promocoes = [{ ...n, id: `nova-${++seq}`, diasSemana: [], situacao: n.estado }, ...promocoes];
  },
};
