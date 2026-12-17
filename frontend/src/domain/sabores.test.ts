import { expect, it } from 'vitest';
import { CATALOGO } from '@/mocks/produtos';
import { produtos, itemParaApi } from '@/services/http/cardapio';
import { catalogoPlano } from './catalogo';

it.each([true, false])('separa sabores, preços e disponibilidade com tamanho = %s', (comTamanho) => {
  const c = structuredClone(CATALOGO);
  const p = c.categorias[0]!.produtos[0]!;
  const tamanho = comTamanho ? c.tamanhos[0]! : null;
  p.tipo = comTamanho ? 'tamanhos' : 'item';
  p.disponivel = true;
  p.variacoes = ['Limão', 'Guaraná'].map((sabor, i) => ({
    id: 'v' + i, tamanho, sabor, disponivel: i === 1, base: 500 + i * 100, preco: 500 + i * 100, promocao: null,
  }));
  const linhas = produtos(c).filter((l) => l.grupo === p.id);
  expect(linhas[0]?.off).toBeTruthy();
  expect(linhas[1]?.off).toBeUndefined();
  expect(linhas[1]?.tamanho).toContain('Guaraná');
  expect(itemParaApi({ id: linhas[1]!.id, q: 1 })).toMatchObject({ sabores: [p.id], tamanhoId: tamanho?.id ?? null, variacaoId: 'v1' });
  const equipe = catalogoPlano(c).produtos.filter((l) => l.produtoId === p.id);
  expect(equipe.map((l) => l.id)).toEqual(linhas.map((l) => l.id));
  expect(equipe.map((l) => [l.flag, l.preco])).toEqual([['indisp', 5], ['', 6]]);
});
