import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { criarCategoria, criarComplemento, criarProduto, criarTamanho, montarCatalogo } from '../src/catalogo/catalogo.ts';
import { carregarCardapioNoturno } from '../src/catalogo/cardapioNoturno.ts';
import { createDb } from '../src/db/index.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
const noite = new Date('2026-12-10T23:00:00Z');

// Como está a homologação: categorias e tamanhos já criados, duas pizzas e uma borda de teste.
beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  const salgadas = await criarCategoria(db, dono, { nome: 'Pizza salgadas' });
  await criarCategoria(db, dono, { nome: 'Pizza doces' });
  const broto = await criarTamanho(db, dono, { nome: 'Broto' });
  const trad = await criarTamanho(db, dono, { nome: 'Tradicional' });
  const precos = [
    { tamanhoId: broto.id, centavos: 3700 },
    { tamanhoId: trad.id, centavos: 4200 },
  ];
  await criarProduto(db, dono, { categoriaId: salgadas.id, nome: 'Pizza mussarela', tipo: 'pizza', precos });
  await criarProduto(db, dono, { categoriaId: salgadas.id, nome: 'Pizza calabresa', tipo: 'pizza', precos });
  await criarComplemento(db, dono, { tipo: 'borda', nome: 'Catupiry', categorias: [salgadas.id], precos: [{ tamanhoId: broto.id, centavos: 500 }, { tamanhoId: trad.id, centavos: 1000 }] });
});

describe('cardápio noturno (CAR-006 e)', () => {
  it('sobe 65 pizzas numeradas e 5 bordas, desativa os testes e pode rodar de novo sem duplicar', async () => {
    const r = await carregarCardapioNoturno(db, dono);
    expect(r).toMatchObject({ criadas: 65, atualizadas: 0, bordasCriadas: 4, bordasAtualizadas: 1 });
    expect(r.desativadas.sort()).toEqual(['Pizza calabresa', 'Pizza mussarela']);
    expect(await carregarCardapioNoturno(db, dono)).toMatchObject({ criadas: 0, atualizadas: 65, bordasCriadas: 0, bordasAtualizadas: 5, desativadas: [] });

    const cat = await montarCatalogo(db, { canal: 'delivery', instante: noite });
    const produtosDe = (n: string) => cat.categorias.find((c) => c.nome === n)?.produtos ?? [];
    const salgadas = produtosDe('Pizza salgadas');
    const doces = produtosDe('Pizza doces');
    expect(salgadas.map((p) => p.numero)).toEqual(Array.from({ length: 56 }, (_, i) => i + 1));
    expect(doces.map((p) => p.numero)).toEqual(Array.from({ length: 9 }, (_, i) => i + 57));
    const calabresa = salgadas.find((p) => p.numero === 19);
    expect(calabresa).toMatchObject({ nome: 'Calabresa', descricao: 'Calabresa, cebola e azeitonas', turnos: ['noite'] });
    expect(calabresa?.variacoes.map((v) => [v.tamanho?.nome, v.base]).sort()).toEqual([
      ['Broto', 2500],
      ['Tradicional', 3800],
    ]);
    expect(doces.find((p) => p.numero === 62)?.nome).toBe("MM'S");

    const bordas = cat.complementos.filter((c) => c.tipo === 'borda');
    expect(bordas.map((b) => [b.nome, b.padrao, b.precos])).toEqual([
      ['Catupiry', true, [{ tamanhoId: null, centavos: 0 }]],
      ['Chocolate branco e preto', false, [{ tamanhoId: null, centavos: 1000 }]],
      ['Goiabada', false, [{ tamanhoId: null, centavos: 1000 }]],
      ['Cheddar', false, [{ tamanhoId: null, centavos: 700 }]],
      ['Mussarela', false, [{ tamanhoId: null, centavos: 1200 }]],
    ]);
    const idDe = (n: string) => cat.categorias.find((c) => c.nome === n)?.id;
    expect(bordas.find((b) => b.nome === 'Goiabada')?.categorias).toEqual([idDe('Pizza doces')]);
    expect(bordas.find((b) => b.nome === 'Catupiry')?.categorias).toEqual([idDe('Pizza salgadas')]);
  });
});
