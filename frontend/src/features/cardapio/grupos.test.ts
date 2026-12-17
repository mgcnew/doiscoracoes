import { it, expect } from 'vitest';
import { grupos, opcoesDeSabor, pertence } from './grupos';
import { itemParaApi } from '@/services/http/cardapio';

it('agrupa por marca e conserva somente os tamanhos vendáveis do sabor escolhido', () => {
  const bebida = (nome: string, tamanho: string, off?: string) => ({
    nome, tamanho, grupo: nome, tamanhoId: tamanho, id: nome + '|' + tamanho, off,
    cat: 'Bebidas', semMeioAMeio: true as const, desc: '', preco: 5,
  });
  const lista = grupos([bebida('Dolly Guaraná', '2 L'), bebida('Dolly Laranja', '350 ml'),
    bebida('Dolly Laranja', '2 L', 'Indisponível'), bebida('Fanta Uva', '2 L'),
    bebida('Fanta Laranja', '600 ml'), bebida('Coca-Cola', '2 L')]);
  expect(lista.map((g) => g.nome)).toEqual(['Dolly', 'Fanta', 'Coca-Cola']);
  expect(pertence(lista[0]!, 'Dolly Laranja')).toBe(true);
  const opcoes = opcoesDeSabor(lista[0]!.linhas, 'Laranja');
  expect(opcoes.map((l) => l.tamanho)).toEqual(['350 ml']);
  expect(itemParaApi({ id: opcoes[0]!.id, q: 1 })).toMatchObject({ sabores: ['Dolly Laranja'], tamanhoId: '350 ml' });
  expect(opcoesDeSabor(lista[1]!.linhas, 'Guaraná')).toEqual([]);
  expect(lista[2]!.linhas[0]?.sabor).toBeUndefined();
});
