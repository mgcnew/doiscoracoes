import { describe, expect, it } from 'vitest';
import {
  aplicarDescontoManual,
  horaLocal,
  melhorPreco,
  precoComPromocao,
  precoItem,
  promocaoValeAgora,
  situacao,
  type Promocao,
} from '../src/catalogo/preco.ts';

// Sexta-feira, 27/11/2026, 20h30 em São Paulo (UTC−3).
const sexta2030 = new Date('2026-11-27T23:30:00Z');
const salao = { canal: 'salao' as const, instante: sexta2030 };

const promo = (extra: Partial<Promocao> = {}): Promocao => ({
  id: 'p1',
  nome: 'Promoção',
  tipo: 'preco_fixo',
  valor: 5000,
  inicio: '2026-11-23',
  fim: '2026-11-29',
  diasSemana: [],
  horaInicio: null,
  horaFim: null,
  canais: ['salao', 'balcao', 'retirada', 'delivery'],
  estado: 'ativa',
  alvos: [{ produtoId: 'calabresa', variacaoId: null }],
  ...extra,
});

describe('fuso do restaurante', () => {
  it('usa a data e a hora de São Paulo, não as do servidor', () => {
    expect(horaLocal(sexta2030)).toEqual({ data: '2026-11-27', diaSemana: 5, hora: '20:30:00' });
    // 01h30 UTC do dia 28 ainda é dia 27 em São Paulo.
    expect(horaLocal(new Date('2026-11-28T01:30:00Z')).data).toBe('2026-11-27');
  });
});

describe('vigência da promoção (C-11)', () => {
  it('agendada antes do início, encerrada depois do fim, pausada não vale', () => {
    expect(situacao(promo({ inicio: '2026-11-28' }), sexta2030)).toBe('agendada');
    expect(situacao(promo({ fim: '2026-11-26' }), sexta2030)).toBe('encerrada');
    expect(situacao(promo({ fim: null }), sexta2030)).toBe('ativa');
    expect(promocaoValeAgora(promo({ estado: 'pausada' }), salao)).toBe(false);
  });

  it('respeita canal, dia da semana e horário, inclusive depois da meia-noite', () => {
    expect(promocaoValeAgora(promo({ canais: ['delivery'] }), salao)).toBe(false);
    expect(promocaoValeAgora(promo({ diasSemana: [5, 6] }), salao)).toBe(true);
    expect(promocaoValeAgora(promo({ diasSemana: [1] }), salao)).toBe(false);
    expect(promocaoValeAgora(promo({ horaInicio: '18:00:00', horaFim: '23:30:00' }), salao)).toBe(true);
    expect(promocaoValeAgora(promo({ horaInicio: '11:00:00', horaFim: '15:00:00' }), salao)).toBe(false);
    expect(promocaoValeAgora(promo({ horaInicio: '22:00:00', horaFim: '02:00:00' }), salao)).toBe(false);
    expect(promocaoValeAgora(promo({ horaInicio: '20:00:00', horaFim: '02:00:00' }), salao)).toBe(true);
  });
});

describe('preço com promoção', () => {
  it('percentual arredonda ao centavo; preço fixo nunca sobe o preço', () => {
    expect(precoComPromocao(6490, { tipo: 'percentual', valor: 1000 })).toBe(5841);
    expect(precoComPromocao(6490, { tipo: 'preco_fixo', valor: 5490 })).toBe(5490);
    expect(precoComPromocao(4990, { tipo: 'preco_fixo', valor: 5490 })).toBe(4990);
  });

  it('PRC-002: duas promoções para o mesmo item, vale só a de menor preço', () => {
    const r = melhorPreco({ produtoId: 'calabresa', variacaoId: 'g' }, 6490, [
      promo({ id: 'a', nome: 'R$ 54,90', valor: 5490 }),
      promo({ id: 'b', nome: '20%', tipo: 'percentual', valor: 2000 }),
    ], salao);
    expect(r).toEqual({ base: 6490, preco: 5192, promocao: { id: 'b', nome: '20%' } });
  });

  it('promoção de uma variação não vale para outra do mesmo produto', () => {
    const soG = promo({ alvos: [{ produtoId: 'calabresa', variacaoId: 'g' }] });
    expect(melhorPreco({ produtoId: 'calabresa', variacaoId: 'm' }, 4990, [soG], salao).promocao).toBeNull();
    expect(melhorPreco({ produtoId: 'calabresa', variacaoId: 'g' }, 6490, [soG], salao).preco).toBe(5000);
  });
});

describe('meio a meio (C-Q13)', () => {
  it('custa o maior dos preços já com as promoções de cada sabor', () => {
    // Calabresa G R$ 64,90 em promoção por R$ 50,00; mussarela G R$ 59,90 sem promoção → R$ 59,90.
    const r = precoItem(
      [
        { produtoId: 'calabresa', variacaoId: 'g-cal', base: 6490 },
        { produtoId: 'mussarela', variacaoId: 'g-mus', base: 5990 },
      ],
      [],
      [promo()],
      salao,
    );
    expect(r.precoProduto).toBe(5990);
    expect(r.sabores.map((s) => s.preco)).toEqual([5000, 5990]);
  });

  it('a mesma promoção não é aplicada duas vezes, e bordas e adicionais somam por fora', () => {
    const r = precoItem(
      [
        { produtoId: 'calabresa', variacaoId: 'g-cal', base: 6490 },
        { produtoId: 'calabresa', variacaoId: 'g-cal', base: 6490 },
      ],
      [1200, 500],
      [promo()],
      salao,
    );
    expect(r).toMatchObject({ precoProduto: 5000, complementos: 1700, unitario: 6700 });
  });

  it('item tem um ou dois sabores', () => {
    expect(() => precoItem([], [], [], salao)).toThrow();
  });
});

describe('desconto manual (PRC-001)', () => {
  it('exemplo do Documento Mestre: R$ 60, promoção R$ 50, desconto de 10% → R$ 45', () => {
    const comPromocao = melhorPreco({ produtoId: 'calabresa', variacaoId: 'g' }, 6000, [promo()], salao).preco;
    expect(comPromocao).toBe(5000);
    expect(aplicarDescontoManual(comPromocao, { tipo: 'percentual', centesimos: 1000 })).toBe(4500);
  });

  it('nunca deixa o preço negativo', () => {
    expect(aplicarDescontoManual(1000, { tipo: 'valor', centavos: 1500 })).toBe(0);
  });
});
