import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { cardapioPublico, definirHorarios } from '../src/cardapio/cardapio.ts';
import { criarCategoria, criarProduto, criarPromocao } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { acrescentarItens, cancelarItem, criarPedido } from '../src/pedidos/pedidos.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

// Quarta, 02/12/2026, 12h30 em São Paulo.
const almoco = new Date('2026-12-02T15:30:00Z');

let dono: Ator;
let paulo: Ator;
let selfService: string;
let coca: string;

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  paulo = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Paulo', cargo: 'Garçom', perfil: 'atendente' })).pessoa.id);
  const refeicoes = await criarCategoria(db, dono, { nome: 'Self service' });
  selfService = (await criarProduto(db, dono, { categoriaId: refeicoes.id, nome: 'Self-service', tipo: 'peso', turnos: ['almoco'], precos: [{ tamanhoId: null, centavos: 6990 }] })).id;
  const bebidas = await criarCategoria(db, dono, { nome: 'Bebidas' });
  coca = (await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Coca lata', tipo: 'item', vaiCozinha: true, precos: [{ tamanhoId: null, centavos: 600 }] })).id;
});

const prato = (gramas: number) => ({ quantidade: 1, sabores: [selfService], pesoGramas: gramas });

describe('comida por peso (decisões de 04/12/2026)', () => {
  it('peso × preço do quilo, ao centavo mais próximo; cada pesagem é uma linha', async () => {
    const p = await criarPedido(db, paulo, { canal: 'salao', mesa: 3, itens: [prato(532), prato(410)] }, almoco);
    expect(p.itens.map((i) => [i.descricao, i.total, i.pesoGramas])).toEqual([
      ['Self-service, 0,532 kg', 3719, 532],
      ['Self-service, 0,410 kg', 2866, 410],
    ]);
  });

  it('só pratos pesados: entra pronto e não manda comanda para a cozinha', async () => {
    const p = await criarPedido(db, paulo, { canal: 'balcao', itens: [prato(300)] }, almoco);
    expect(p.etapa).toBe('pronto');
    const comandas = await db.selectFrom('impressao').select('id').where('pedido_id', '=', p.id).execute();
    expect(comandas).toHaveLength(0);
  });

  it('pedido misto: a comanda leva só o que é da cozinha; acrescentar e cancelar o prato não imprimem', async () => {
    const p = await criarPedido(db, paulo, { canal: 'balcao', itens: [prato(450), { quantidade: 2, sabores: [coca] }] }, almoco);
    expect(p.etapa).toBe('preparo');
    const [novo] = await db.selectFrom('impressao').select('conteudo').where('pedido_id', '=', p.id).execute();
    expect((novo!.conteudo as { itens: Array<{ descricao: string }> }).itens.map((i) => i.descricao)).toEqual(['Coca lata']);
    await acrescentarItens(db, paulo, p.id, [prato(200)] as never, almoco);
    await cancelarItem(db, dono, p.id, p.itens[0]!.id, 1, 'Pesou errado');
    expect(await db.selectFrom('impressao').select('id').where('pedido_id', '=', p.id).execute()).toHaveLength(1);
  });

  it('peso é obrigatório no produto por peso e recusado nos outros; promoção vale no preço do quilo', async () => {
    await expect(criarPedido(db, paulo, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [selfService] }] }, almoco)).rejects.toMatchObject({ code: 'peso_obrigatorio' });
    await expect(criarPedido(db, paulo, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [coca], pesoGramas: 300 }] }, almoco)).rejects.toMatchObject({ code: 'peso_invalido' });
    await expect(criarPedido(db, paulo, { canal: 'balcao', itens: [{ quantidade: 2, sabores: [selfService], pesoGramas: 300 }] }, almoco)).rejects.toMatchObject({ code: 'peso_invalido' });
    await criarPromocao(db, dono, {
      nome: 'Quilo a 59,90 na quarta',
      tipo: 'preco_fixo',
      valor: 5990,
      inicio: '2026-12-01',
      canais: ['salao', 'balcao'],
      estado: 'ativa',
      alvos: [{ produtoId: selfService, variacaoId: (await db.selectFrom('variacao').select('id').where('produto_id', '=', selfService).executeTakeFirstOrThrow()).id }],
    });
    const p = await criarPedido(db, paulo, { canal: 'balcao', itens: [prato(1000)] }, almoco);
    expect(p.itens[0]!.total).toBe(5990);
  });

  it('não aparece no cardápio digital do cliente', async () => {
    await definirHorarios(db, dono, { turnos: [{ id: 'almoco', nome: 'Almoço', inicio: '11:00', fim: '15:00' }], dias: { '3': ['almoco'] }, especiais: [] });
    const { catalogo } = await cardapioPublico(db, 'retirada', almoco);
    expect(catalogo.categorias.flatMap((c) => c.produtos).map((p) => p.nome)).toEqual(['Coca lata']);
  });
});

describe('trocar unidade por peso no cadastro', () => {
  it('produto de preço único passa a ser por peso, e o preço vira o do quilo; pizza só troca com os preços novos', async () => {
    const { alterarProduto } = await import('../src/catalogo/catalogo.ts');
    await alterarProduto(db, dono, coca, { tipo: 'peso' });
    const p = await criarPedido(db, paulo, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [coca], pesoGramas: 500 }] }, almoco);
    expect(p.itens[0]!.total).toBe(300);
    const pizzas = await criarCategoria(db, dono, { nome: 'Pizzas' });
    const { criarTamanho } = await import('../src/catalogo/catalogo.ts');
    const g = (await criarTamanho(db, dono, { nome: 'Grande' })).id;
    const pizza = (await criarProduto(db, dono, { categoriaId: pizzas.id, nome: 'Calabresa', tipo: 'pizza', precos: [{ tamanhoId: g, centavos: 6490 }] })).id;
    await expect(alterarProduto(db, dono, pizza, { tipo: 'peso' })).rejects.toMatchObject({ code: 'precos_obrigatorios' });
    await expect(alterarProduto(db, dono, pizza, { tipo: 'item', precos: [{ tamanhoId: g, centavos: 100 }] })).rejects.toMatchObject({ code: 'preco_unico' });
  });

  it('CAR-003 (d): item de preço único vira pizza por tamanho e muda de categoria ao editar', async () => {
    const { alterarProduto, criarTamanho, montarCatalogo } = await import('../src/catalogo/catalogo.ts');
    const almocoCat = await criarCategoria(db, dono, { nome: 'Almoço' });
    const pizzas = await criarCategoria(db, dono, { nome: 'Pizza salgadas' });
    const broto = (await criarTamanho(db, dono, { nome: 'Broto' })).id;
    const trad = (await criarTamanho(db, dono, { nome: 'Tradicional' })).id;
    const mussarela = (await criarProduto(db, dono, { categoriaId: almocoCat.id, nome: 'Pizza mussarela', tipo: 'item', precos: [{ tamanhoId: null, centavos: 4200 }] })).id;
    await alterarProduto(db, dono, mussarela, { categoriaId: pizzas.id, nome: 'Mussarela', tipo: 'pizza', precos: [{ tamanhoId: broto, centavos: 3990 }, { tamanhoId: trad, centavos: 5490 }] });
    const c = await montarCatalogo(db, { canal: 'delivery', instante: almoco });
    const p = c.categorias.find((x) => x.id === pizzas.id)!.produtos.find((x) => x.id === mussarela)!;
    expect(p.tipo).toBe('pizza');
    expect(p.variacoes.map((v) => [v.tamanho?.nome, v.base])).toEqual([['Broto', 3990], ['Tradicional', 5490]]);
  });
});
