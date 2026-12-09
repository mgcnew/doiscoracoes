import { describe, expect, it } from 'vitest';
import { chaveDoItem, complementosDe, descricaoDoItem, precoDoItem, type ComplementoCardapio, type MenuProduct } from './cardapio';

const linha = (id: string, nome: string, tamanho: string, preco: number, cat = 'salgadas'): MenuProduct => ({ id: `${id}|${tamanho}`, cat, nome, desc: '', preco, grupo: id, tamanho: tamanho === 'b' ? 'Broto' : 'Tradicional', tamanhoId: tamanho });
const produtos = [linha('calabresa', 'Calabresa', 't', 54.9), linha('portuguesa', 'Portuguesa', 't', 72.9), linha('calabresa', 'Calabresa', 'b', 44.9), linha('chocolate', 'Chocolate', 't', 47.9, 'doces')];
const complementos: ComplementoCardapio[] = [
  { id: 'catupiry', tipo: 'borda', nome: 'Borda de catupiry', categorias: ['salgadas'], precos: [{ tamanhoId: 'b', preco: 8 }, { tamanhoId: 't', preco: 12 }] },
  { id: 'bacon', tipo: 'adicional', nome: 'Bacon', categorias: ['salgadas'], precos: [{ tamanhoId: null, preco: 6 }] },
  { id: 'granulado', tipo: 'adicional', nome: 'Granulado', categorias: ['doces'], precos: [{ tamanhoId: 't', preco: 3 }] },
];

describe('pizza montada no cardápio do cliente (CAR-003)', () => {
  it('meio a meio cobra o sabor mais caro; borda pelo tamanho e adicional de preço único somam', () => {
    const item = { id: 'calabresa|t', segundo: 'portuguesa|t', complementos: ['catupiry', 'bacon'], obs: 'sem cebola' };
    expect(precoDoItem(produtos, complementos, item)).toBe(90.9);
    expect(descricaoDoItem(produtos, complementos, item)).toBe('Meio Calabresa e meio Portuguesa, Tradicional + Borda de catupiry, Bacon');
    expect(precoDoItem(produtos, complementos, { id: 'calabresa|b', complementos: ['catupiry'], obs: '' })).toBe(52.9);
  });

  it('salgada com doce pode (decisão de 09/12/2026); as opções são da categoria do primeiro sabor', () => {
    const item = { id: 'chocolate|t', segundo: 'calabresa|t', complementos: [], obs: '' };
    expect(precoDoItem(produtos, complementos, item)).toBe(54.9);
    expect(complementosDe(complementos, produtos[3]!).map((c) => c.id)).toEqual(['granulado']);
    // Granulado só tem preço na Tradicional: some no Broto.
    expect(complementosDe(complementos, { ...produtos[3]!, tamanhoId: 'b' })).toEqual([]);
  });

  it('itens iguais têm a mesma chave, em qualquer ordem dos adicionais; observação diferente separa', () => {
    const a = { id: 'calabresa|t', complementos: ['bacon', 'catupiry'], obs: 'sem cebola ' };
    expect(chaveDoItem(a)).toBe(chaveDoItem({ ...a, complementos: ['catupiry', 'bacon'], obs: 'sem cebola' }));
    expect(chaveDoItem(a)).not.toBe(chaveDoItem({ ...a, obs: '' }));
  });
});
