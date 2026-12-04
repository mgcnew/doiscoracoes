import { comFotos } from './fotos';
import type { CatalogoService } from '../contracts/catalogo';
import { catalogoPlano } from '@/domain/catalogo';
import { precoDoComplemento } from '@/domain/produtos';
import { CATALOGO } from '@/mocks/produtos';

/** SIMULADO: o mesmo catálogo de `mocks/produtos`, sem promoções no cálculo. */
export const mockCatalogo: CatalogoService = {
  async getCatalogo() {
    return catalogoPlano(comFotos(CATALOGO));
  },
  async completo() {
    return structuredClone(CATALOGO);
  },
  async preco(_canal, item) {
    const produtos = CATALOGO.categorias.flatMap((c) => c.produtos);
    const sabores = item.sabores.map((id) => produtos.find((p) => p.id === id));
    const precos = sabores.map((p) => p?.variacoes.find((v) => (v.tamanho?.id ?? null) === item.tamanhoId)?.preco ?? 0);
    const extras = item.complementos.map((id) => CATALOGO.complementos?.find((c) => c.id === id));
    const tamanho = CATALOGO.tamanhos.find((t) => t.id === item.tamanhoId)?.nome;
    const nomes = sabores.length === 2 ? `meio ${sabores[0]?.nome} e meio ${sabores[1]?.nome}` : (sabores[0]?.nome ?? '');
    return {
      unitario: Math.max(...precos) + extras.reduce((t, c) => t + ((c && precoDoComplemento(c, item.tamanhoId)) ?? 0), 0),
      descricao: [tamanho ? `${nomes}, ${tamanho}` : nomes, extras.map((c) => c?.nome).join(', ')].filter(Boolean).join(' + '),
    };
  },
};
