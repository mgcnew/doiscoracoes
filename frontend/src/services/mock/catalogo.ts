import { mockProdutos } from './produtos';
import type { CatalogoService } from '../contracts/catalogo';
import { catalogoPlano } from '@/domain/catalogo';
import { precoDoComplemento } from '@/domain/produtos';

/** SIMULADO: o mesmo catálogo de `mocks/produtos`, sem promoções no cálculo. */
export const mockCatalogo: CatalogoService = {
  async getCatalogo() {
    return catalogoPlano(await mockProdutos.catalogo());
  },
  async completo() {
    return mockProdutos.catalogo();
  },
  async preco(_canal, item) {
    const catalogo = await mockProdutos.catalogo();
    const produtos = catalogo.categorias.flatMap((c) => c.produtos);
    const sabores = item.sabores.map((id) => produtos.find((p) => p.id === id));
    if (sabores.some(p => p?.foraDoDia)) throw new Error('Este produto não é vendido hoje.');
    if (sabores.some(p => {
      const v = p?.variacoes.find(x => (x.tamanho?.id ?? null) === item.tamanhoId);
      return v?.canaisVenda && !v.canaisVenda.includes(_canal);
    })) throw new Error('Este produto não é vendido nesta modalidade.');
    const precos = sabores.map((p) => p?.variacoes.find((v) => (v.tamanho?.id ?? null) === item.tamanhoId)?.preco ?? 0);
    const extras = item.complementos.map((id) => catalogo.complementos?.find((c) => c.id === id));
    const tamanho = catalogo.tamanhos.find((t) => t.id === item.tamanhoId)?.nome;
    const nomes = sabores.length === 2 ? `meio ${sabores[0]?.nome} e meio ${sabores[1]?.nome}` : (sabores[0]?.nome ?? '');
    return {
      unitario: Math.max(...precos) + extras.reduce((t, c) => t + ((c && precoDoComplemento(c, item.tamanhoId)) ?? 0), 0),
      descricao: [tamanho ? `${nomes}, ${tamanho}` : nomes, extras.map((c) => c?.nome).join(', ')].filter(Boolean).join(' + '),
    };
  },
};
