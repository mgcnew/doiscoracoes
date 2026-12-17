import type { ProdutosService } from '../contracts/produtos';
import type { PromocoesService } from '../contracts/promocoes';
import type { Catalogo, EstruturaCatalogo, Promocao } from '@/domain/produtos';
import { api } from './client';

/** Rotas `/catalogo` e `/produtos` do backend. */
export const httpProdutos: ProdutosService = {
  catalogo: () => api<Catalogo>('GET', '/catalogo?canal=salao'),
  async definirDisponivel(id, disponivel, variacaoId) {
    await api('POST', `/produtos/${id}/disponibilidade`, { disponivel, variacaoId });
  },
  async salvar(id, dados, precos) {
    // Tipo, categoria e preços numa operação só (CAR-003 d).
    await api('PATCH', `/produtos/${id}`, { ...dados, precos });
  },
  async criar(produto) {
    const r = await api<{ id: string }>('POST', '/produtos', produto);
    return { id: r.id };
  },
  estrutura: () => api<EstruturaCatalogo>('GET', '/catalogo/estrutura'),
  async criarCategoria(nome) {
    await api('POST', '/categorias', { nome, ordem: 99 });
  },
  async alterarCategoria(id, mudanca) {
    await api('PATCH', `/categorias/${id}`, mudanca);
  },
  async definirTamanhosDaCategoria(id, tamanhos) {
    await api('PUT', `/categorias/${id}/tamanhos`, { tamanhos });
  },
  async criarTamanho(nome, fatias) {
    await api('POST', '/tamanhos', { nome, fatias, ordem: 99 });
  },
  async alterarTamanho(id, mudanca) {
    await api('PATCH', `/tamanhos/${id}`, mudanca);
  },
  async criarComplemento(tipo, d) {
    await api('POST', '/complementos', { tipo, nome: d.nome, padrao: tipo === 'borda' && !!d.padrao, precos: d.precos, categorias: d.categorias });
  },
  async alterarComplemento(id, d) {
    await api('PUT', `/complementos/${id}`, d);
  },
  async definirDisponivelComplemento(id, disponivel) {
    await api('POST', `/complementos/${id}/disponibilidade`, { disponivel });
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
    const r = await api<{ id: string }>('POST', '/promocoes', { ...p, horaInicio: p.horaInicio ?? undefined, horaFim: p.horaFim ?? undefined });
    return { id: r.id };
  },
  async alterar(id, p) {
    await api('PUT', `/promocoes/${id}`, { ...p, horaInicio: p.horaInicio ?? undefined, horaFim: p.horaFim ?? undefined });
  },
  async encerrar(id) {
    await api('POST', `/promocoes/${id}/encerrar`);
  },
  async excluir(id) {
    await api('DELETE', `/promocoes/${id}`);
  },
};
