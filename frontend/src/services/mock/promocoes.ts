import { fotosDemo } from './fotos';
import type { PromocoesService } from '../contracts/promocoes';
import type { Promocao } from '@/domain/produtos';
import { PROMOCOES } from '@/mocks/produtos';

/** SIMULADO: guarda na memória da aba e não muda os preços do catálogo. */
let promocoes: Promocao[] = structuredClone(PROMOCOES);
let seq = 0;

export const mockPromocoes: PromocoesService = {
  async listar() {
    // A imagem posta na demonstração fica em memória (data:).
    return structuredClone(promocoes).map((p) => ({ ...p, imagem: fotosDemo.get(`promo-${p.id}`) ?? p.imagem ?? null }));
  },
  async definirEstado(id, estado) {
    promocoes = promocoes.map((p) => (p.id === id ? { ...p, estado, situacao: estado } : p));
  },
  async criar(n) {
    const id = `nova-${++seq}`;
    promocoes = [{ ...n, id, situacao: n.estado }, ...promocoes];
    return { id };
  },
  async alterar(id, n) {
    promocoes = promocoes.map((p) => (p.id === id ? { ...n, id, estado: p.estado === 'pausada' ? 'pausada' : n.estado, situacao: p.estado === 'pausada' ? 'pausada' : n.estado } : p));
  },
  async encerrar(id) {
    const ontem = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    promocoes = promocoes.map((p) => (p.id === id ? { ...p, fim: ontem, inicio: p.inicio > ontem ? ontem : p.inicio, situacao: 'encerrada' } : p));
  },
  async excluir(id) {
    promocoes = promocoes.filter((p) => p.id !== id);
  },
};
