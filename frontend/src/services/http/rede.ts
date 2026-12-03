import type { RedeService } from '../contracts/rede';
import type { AparelhoRestaurante } from '@/domain/rede';
import { aparelhoStore, api } from './client';

/** Id do aparelho marcado neste navegador, para a tela saber qual é "este". */
const ID_KEY = 'dc.aparelho.id';
const idStore = {
  get: () => {
    try {
      return window.localStorage.getItem(ID_KEY);
    } catch {
      return null;
    }
  },
  set: (id: string | null) => {
    try {
      if (id) window.localStorage.setItem(ID_KEY, id);
      else window.localStorage.removeItem(ID_KEY);
    } catch {
      /* ignorado */
    }
  },
};

export const httpRede: RedeService = {
  async situacao() {
    const r = await api<{ exigir: boolean; esteEndereco: string; esteNaRede: boolean; aparelhos: AparelhoRestaurante[] }>('GET', '/configuracoes/rede');
    const meu = idStore.get();
    return { ...r, disponivel: true, esteMarcado: !!aparelhoStore.get() && r.aparelhos.some((a) => a.id === meu) };
  },
  async definirExigencia(exigir) {
    await api('PUT', '/configuracoes/rede', { exigir });
  },
  async marcarEsteAparelho(nome) {
    const r = await api<{ id: string; codigo: string }>('POST', '/configuracoes/aparelhos', { nome });
    aparelhoStore.set(r.codigo);
    idStore.set(r.id);
  },
  async remover(id) {
    await api('DELETE', `/configuracoes/aparelhos/${id}`);
    if (idStore.get() === id) {
      aparelhoStore.set(null);
      idStore.set(null);
    }
  },
};
