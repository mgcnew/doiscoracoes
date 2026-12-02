import type { ProdutosService } from '../contracts/produtos';
import type { PromocoesService } from '../contracts/promocoes';
import type { Catalogo, Promocao } from '@/domain/produtos';
import { api } from './client';

/** Rotas `/catalogo` e `/produtos` do backend. */
export const httpProdutos: ProdutosService = {
  catalogo: () => api<Catalogo>('GET', '/catalogo?canal=salao'),
  async definirDisponivel(id, disponivel) {
    await api('POST', `/produtos/${id}/disponibilidade`, { disponivel });
  },
  async salvar(id, dados, precos) {
    await api('PATCH', `/produtos/${id}`, dados);
    await api('PUT', `/produtos/${id}/precos`, precos);
  },
  async criar(produto) {
    await api('POST', '/produtos', produto);
  },
};

/** Rotas `/promocoes` do backend. */
export const httpPromocoes: PromocoesService = {
  async listar() {
    return (await api<{ promocoes: Promocao[] }>('GET', '/promocoes')).promocoes;
  },
  async definirEstado(id, estado) {
    await api('POST', `/promocoes/${id}/estado`, { estado });
  },
  async criar(p) {
    await api('POST', '/promocoes', { ...p, horaInicio: p.horaInicio ?? undefined, horaFim: p.horaFim ?? undefined });
  },
};
