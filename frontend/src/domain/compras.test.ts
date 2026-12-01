import { describe, expect, it } from 'vitest';
import { conferir, totalNota } from './compras';
import { NOTA_ITENS } from '@/mocks/compras';

const inicial = Object.fromEntries(NOTA_ITENS.map((i) => [i.id, i.recebidoInicial ?? i.qNota]));

describe('conferência da nota', () => {
  it('total da NF-e 4907 é R$ 2.212,80', () => {
    expect(totalNota(NOTA_ITENS)).toBe(2212.8);
  });
  it('bloqueia enquanto há item novo sem cadastro e registra faltas', () => {
    const c = conferir(NOTA_ITENS, inicial, {});
    expect(c.podeSeguir).toBe(false);
    expect(c.faltas).toEqual([{ nome: 'Cerveja 600 ml', falta: 6, valor: 38.4 }]);
    expect(c.unidades).toBe(414);
    expect(conferir(NOTA_ITENS, inicial, { f: true }).podeSeguir).toBe(true);
  });
});
