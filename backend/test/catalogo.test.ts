import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { hashPin } from '../src/acesso/pin.ts';
import { entrar } from '../src/acesso/sessao.ts';
import {
  calcularItem,
  criarCategoria,
  criarComplemento,
  criarProduto,
  alterarPromocao,
  criarPromocao,
  criarTamanho,
  encerrarPromocao,
  excluirPromocao,
  definirDisponivel,
  definirPrecos,
  montarCatalogo,
  alterarProduto,
} from '../src/catalogo/catalogo.ts';
import { alterarComplemento } from '../src/catalogo/estrutura.ts';
import { createDb } from '../src/db/index.ts';
import { criarPedido } from '../src/pedidos/pedidos.ts';
import { acessoTeste, limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
const app = buildApp({ db, acesso: acessoTeste });

afterAll(async () => {
  await app.close();
  await db.destroy();
});

// Sexta, 27/11/2026, 20h30 em São Paulo.
const noite = new Date('2026-11-27T23:30:00Z');
const almoco = new Date('2026-11-27T15:00:00Z');

let dono: Ator;
let ids: { pizzas: string; bebidas: string; m: string; g: string; calabresa: string; mussarela: string; coca: string; borda: string; bacon: string; calabresaG: string };

beforeEach(async () => {
  await limparBanco(db);
  const { pessoa } = await criarPrimeiroProprietario(db, { nome: 'Valdeci' });
  dono = await carregarAtor(db, pessoa.id);
  const pizzas = await criarCategoria(db, dono, { nome: 'Pizzas', ordem: 1 });
  const bebidas = await criarCategoria(db, dono, { nome: 'Bebidas', ordem: 2 });
  const m = await criarTamanho(db, dono, { nome: 'Média', fatias: 6, ordem: 1 });
  const g = await criarTamanho(db, dono, { nome: 'Grande', fatias: 8, ordem: 2 });
  const precos = (media: number, grande: number) => [
    { tamanhoId: m.id, centavos: media },
    { tamanhoId: g.id, centavos: grande },
  ];
  const calabresa = await criarProduto(db, dono, { categoriaId: pizzas.id, nome: 'Calabresa', tipo: 'pizza', precos: precos(4990, 6490) });
  const mussarela = await criarProduto(db, dono, { categoriaId: pizzas.id, nome: 'Mussarela', tipo: 'pizza', precos: precos(4490, 5990) });
  const coca = await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Coca-Cola 2 L', tipo: 'item', precos: [{ tamanhoId: null, centavos: 1400 }] });
  const borda = await criarComplemento(db, dono, { tipo: 'borda', nome: 'Catupiry', categorias: [pizzas.id], precos: [{ tamanhoId: m.id, centavos: 800 }, { tamanhoId: g.id, centavos: 1000 }] });
  const bacon = await criarComplemento(db, dono, { tipo: 'adicional', nome: 'Bacon', categorias: [pizzas.id], precos: [{ tamanhoId: null, centavos: 600 }] });
  const calabresaG = await db.selectFrom('variacao').select('id').where('produto_id', '=', calabresa.id).where('tamanho_id', '=', g.id).executeTakeFirstOrThrow();
  ids = { pizzas: pizzas.id, bebidas: bebidas.id, m: m.id, g: g.id, calabresa: calabresa.id, mussarela: mussarela.id, coca: coca.id, borda: borda.id, bacon: bacon.id, calabresaG: calabresaG.id };
});

const promoNoite = () =>
  criarPromocao(db, dono, {
    nome: 'Calabresa G por R$ 54,90',
    tipo: 'preco_fixo',
    valor: 5490,
    inicio: '2026-11-23',
    fim: '2026-11-29',
    horaInicio: '18:00',
    horaFim: '23:30',
    canais: ['salao', 'delivery'],
    alvos: [{ produtoId: ids.calabresa, variacaoId: ids.calabresaG }],
  });

describe('catálogo único (D-02)', () => {
  it('a mesma lista e o mesmo preço para cada canal, com a promoção de agora', async () => {
    await promoNoite();
    const salao = await montarCatalogo(db, { canal: 'salao', instante: noite });
    const cal = salao.categorias[0]!.produtos.find((p) => p.nome === 'Calabresa')!;
    expect(cal.variacoes.map((v) => [v.tamanho?.nome, v.base, v.preco])).toEqual([
      ['Média', 4990, 4990],
      ['Grande', 6490, 5490],
    ]);
    expect(cal.variacoes[1]!.promocao?.nome).toBe('Calabresa G por R$ 54,90');

    // Balcão não está nos canais da promoção; no almoço ela não vale.
    const balcao = await montarCatalogo(db, { canal: 'balcao', instante: noite });
    expect(balcao.categorias[0]!.produtos.find((p) => p.nome === 'Calabresa')!.variacoes[1]!.preco).toBe(6490);
    const deDia = await montarCatalogo(db, { canal: 'salao', instante: almoco });
    expect(deDia.categorias[0]!.produtos.find((p) => p.nome === 'Calabresa')!.variacoes[1]!.preco).toBe(6490);
  });

  it('bordas e adicionais vêm com preço por tamanho e categorias compatíveis', async () => {
    const c = await montarCatalogo(db, { canal: 'salao', instante: noite });
    expect(c.complementos.find((x) => x.nome === 'Catupiry')).toMatchObject({ tipo: 'borda', categorias: [ids.pizzas] });
  });
});

describe('preço de um item (seção 5.1)', () => {
  it('meio a meio grande com borda, na promoção da noite (C-Q13)', async () => {
    await promoNoite();
    const r = await calcularItem(db, { canal: 'salao', sabores: [ids.calabresa, ids.mussarela], tamanhoId: ids.g, complementos: [ids.borda] }, noite);
    // Calabresa G 64,90 → 54,90; mussarela G 59,90. Vale a maior: 59,90 + borda 10,00.
    expect(r).toMatchObject({ precoProduto: 5990, complementos: 1000, unitario: 6990 });
    expect(r.descricao).toBe('meio Calabresa e meio Mussarela, Grande + Borda de Catupiry');
  });

  it('item de preço único, sem tamanho', async () => {
    expect((await calcularItem(db, { canal: 'balcao', sabores: [ids.coca] }, noite)).unitario).toBe(1400);
  });

  it('recusa o que não pode entrar no pedido', async () => {
    const casos: Array<[Parameters<typeof calcularItem>[1], string]> = [
      [{ canal: 'salao', sabores: [ids.calabresa] }, 'tamanho_obrigatorio'],
      [{ canal: 'salao', sabores: [ids.calabresa, ids.coca], tamanhoId: ids.g }, 'meio_a_meio_invalido'],
      [{ canal: 'salao', sabores: [ids.coca], complementos: [ids.borda] }, 'complemento_incompativel'],
    ];
    for (const [item, codigo] of casos) await expect(calcularItem(db, item, noite)).rejects.toMatchObject({ code: codigo });

    const borda2 = await criarComplemento(db, dono, { tipo: 'borda', nome: 'Cheddar', categorias: [ids.pizzas], precos: [{ tamanhoId: null, centavos: 900 }] });
    await expect(calcularItem(db, { canal: 'salao', sabores: [ids.calabresa], tamanhoId: ids.g, complementos: [ids.borda, borda2.id] }, noite)).rejects.toMatchObject({
      code: 'borda_repetida',
    });
  });

  it('produto desligado no cardápio não entra em canal nenhum (C-Q11)', async () => {
    await definirDisponivel(db, dono, ids.calabresa, false);
    await expect(calcularItem(db, { canal: 'salao', sabores: [ids.calabresa], tamanhoId: ids.m }, noite)).rejects.toMatchObject({ code: 'indisponivel' });
  });
});

describe('número da pizza e borda padrão (CAR-006)', () => {
  it('ordena pelo número, mostra "19 · Calabresa" no pedido e recusa número repetido', async () => {
    await alterarProduto(db, dono, ids.calabresa, { numero: 19 });
    await alterarProduto(db, dono, ids.mussarela, { numero: 1 });
    const cat = await montarCatalogo(db, { canal: 'salao', instante: noite });
    expect(cat.categorias.find((c) => c.id === ids.pizzas)?.produtos.map((p) => [p.numero, p.nome])).toEqual([
      [1, 'Mussarela'],
      [19, 'Calabresa'],
    ]);
    const item = await calcularItem(db, { canal: 'salao', sabores: [ids.calabresa, ids.mussarela], tamanhoId: ids.g }, noite);
    expect(item.descricao).toBe('meio 19 · Calabresa e meio 01 · Mussarela, Grande');
    await expect(alterarProduto(db, dono, ids.mussarela, { numero: 19 })).rejects.toMatchObject({ code: 'numero_em_uso', message: 'O número 19 já é de Calabresa' });
    await expect(criarProduto(db, dono, { categoriaId: ids.pizzas, nome: 'Atum', tipo: 'pizza', numero: 1, precos: [{ tamanhoId: ids.g, centavos: 5000 }] })).rejects.toMatchObject({
      code: 'numero_em_uso',
    });
    // Desativado libera o número.
    await db.updateTable('produto').set({ ativo: false }).where('id', '=', ids.calabresa).execute();
    await expect(alterarProduto(db, dono, ids.mussarela, { numero: 19 })).resolves.toBeTruthy();
  });

  it('borda padrão vem no catálogo; bordas na ordem em que foram cadastradas; adicional não pode ser padrão', async () => {
    const cheddar = await criarComplemento(db, dono, { tipo: 'borda', nome: 'Cheddar', categorias: [ids.pizzas], precos: [{ tamanhoId: null, centavos: 700 }] });
    const abacaxi = await criarComplemento(db, dono, { tipo: 'borda', nome: 'Abacaxi', padrao: true, categorias: [ids.pizzas], precos: [{ tamanhoId: null, centavos: 0 }] });
    const cat = await montarCatalogo(db, { canal: 'salao', instante: noite });
    expect(cat.complementos.filter((c) => c.tipo === 'borda').map((c) => [c.nome, c.padrao])).toEqual([
      ['Catupiry', false],
      ['Cheddar', false],
      ['Abacaxi', true],
    ]);
    expect(cheddar.id).toBeTruthy();
    await expect(criarComplemento(db, dono, { tipo: 'adicional', nome: 'Ovo', padrao: true, categorias: [ids.pizzas], precos: [{ tamanhoId: null, centavos: 300 }] })).rejects.toThrow();
    await expect(alterarComplemento(db, dono, ids.bacon, { nome: 'Bacon', ativo: true, padrao: true, categorias: [ids.pizzas], precos: [{ tamanhoId: null, centavos: 600 }] })).rejects.toMatchObject({
      code: 'padrao_so_borda',
    });
    await alterarComplemento(db, dono, abacaxi.id, { nome: 'Abacaxi', ativo: true, padrao: false, categorias: [ids.pizzas], precos: [{ tamanhoId: null, centavos: 0 }] });
    const depois = await montarCatalogo(db, { canal: 'salao', instante: noite });
    expect(depois.complementos.find((c) => c.id === abacaxi.id)?.padrao).toBe(false);
  });
});

describe('administração', () => {
  it('mudar o preço mantém a variação do tamanho (pedidos antigos continuam ligados) e audita', async () => {
    await definirPrecos(db, dono, ids.calabresa, [
      { tamanhoId: ids.m, centavos: 5190 },
      { tamanhoId: ids.g, centavos: 6690 },
    ]);
    const g = await db.selectFrom('variacao').selectAll().where('id', '=', ids.calabresaG).executeTakeFirstOrThrow();
    expect(g.preco_centavos).toBe(6690);
    const reg = await db.selectFrom('auditoria').select(['acao', 'autor_id']).where('entidade_id', '=', ids.calabresa).where('acao', '=', 'produto.precos').executeTakeFirstOrThrow();
    expect(reg.autor_id).toBe(dono.id);
  });

  it('pizza tem preço por tamanho; item tem preço único', async () => {
    await expect(criarProduto(db, dono, { categoriaId: ids.pizzas, nome: 'X', tipo: 'pizza', precos: [{ tamanhoId: null, centavos: 100 }] })).rejects.toMatchObject({
      code: 'tamanho_obrigatorio',
    });
    await expect(criarProduto(db, dono, { categoriaId: ids.bebidas, nome: 'Y', tipo: 'item', precos: [{ tamanhoId: ids.g, centavos: 100 }] })).rejects.toMatchObject({
      code: 'preco_unico',
    });
  });

  it('promoção inválida é recusada', async () => {
    const base = { nome: 'P', tipo: 'percentual' as const, inicio: '2026-11-23', canais: ['salao' as const], alvos: [{ produtoId: ids.calabresa }] };
    await expect(criarPromocao(db, dono, { ...base, valor: 15_000 })).rejects.toThrow(/100%/);
    await expect(criarPromocao(db, dono, { ...base, valor: 1000, fim: '2026-11-01' })).rejects.toThrow(/fim/);
    await expect(criarPromocao(db, dono, { ...base, valor: 1000, horaInicio: '18:00' })).rejects.toThrow(/horário/);
  });

  it('permissões: atendente liga e desliga no cardápio, mas não muda preço (pr_disp × pr_preco)', async () => {
    const { pessoa } = await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' });
    const camila = await carregarAtor(db, pessoa.id);
    await expect(definirDisponivel(db, camila, ids.coca, false)).resolves.toMatchObject({ disponivel: false });
    await expect(definirPrecos(db, camila, ids.coca, [{ tamanhoId: null, centavos: 1 }])).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(criarPromocao(db, camila, { nome: 'P', tipo: 'percentual', valor: 1000, inicio: '2026-11-23', canais: ['salao'], alvos: [{ produtoId: ids.coca }] })).rejects.toMatchObject({
      code: 'sem_permissao',
    });
  });
});

describe('pela API', () => {
  async function tokenDoDono(): Promise<string> {
    const pin = '2580';
    await db.updateTable('pessoa').set({ pin_hash: await hashPin(pin), pin_provisorio: false }).where('id', '=', dono.id).execute();
    return (await entrar(db, acessoTeste, dono.id, pin)).token;
  }

  it('catálogo e preço exigem sessão', async () => {
    expect((await app.inject({ method: 'GET', url: '/catalogo' })).statusCode).toBe(401);
    const token = await tokenDoDono();
    const res = await app.inject({ method: 'GET', url: '/catalogo?canal=delivery', headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(200);
    expect(res.json().canal).toBe('delivery');
    const preco = await app.inject({
      method: 'POST',
      url: '/catalogo/preco',
      headers: { authorization: `Bearer ${token}` },
      payload: { canal: 'balcao', sabores: [ids.coca] },
    });
    expect(preco.json().unitario).toBe(1400);
    const ruim = await app.inject({ method: 'GET', url: '/catalogo?canal=ifood', headers: { authorization: `Bearer ${token}` } });
    expect(ruim.statusCode).toBe(400);
  });

  it('aceita exatamente o que as telas de Produtos e Promoções enviam', async () => {
    const token = await tokenDoDono();
    const h = { authorization: `Bearer ${token}` };
    const patch = await app.inject({ method: 'PATCH', url: `/produtos/${ids.calabresa}`, headers: h, payload: { nome: 'Calabresa', descricao: null, turnos: ['noite'], controlaEstoque: false } });
    expect(patch.statusCode).toBe(200);
    const put = await app.inject({ method: 'PUT', url: `/produtos/${ids.calabresa}/precos`, headers: h, payload: [{ tamanhoId: ids.g, centavos: 6690 }] });
    expect(put.statusCode).toBe(200);
    const novo = await app.inject({
      method: 'POST',
      url: '/produtos',
      headers: h,
      payload: { nome: 'Bacon com milho', descricao: null, turnos: ['noite'], controlaEstoque: false, categoriaId: ids.pizzas, tipo: 'pizza', precos: [{ tamanhoId: ids.g, centavos: 6890 }] },
    });
    expect(novo.statusCode).toBe(201);
    const promo = await app.inject({
      method: 'POST',
      url: '/promocoes',
      headers: h,
      payload: { nome: 'Teste', tipo: 'percentual', valor: 1000, inicio: '2026-11-23', fim: null, horaInicio: '18:00', horaFim: '23:30', canais: ['salao'], estado: 'rascunho', alvos: [{ produtoId: ids.calabresa, variacaoId: ids.calabresaG }] },
    });
    expect(promo.statusCode).toBe(201);
    const lista = await app.inject({ method: 'GET', url: '/promocoes', headers: h });
    expect(lista.json().promocoes[0]).toMatchObject({ nome: 'Teste', situacao: 'rascunho', horaInicio: '18:00:00' });
    // A calabresa média saiu dos preços: some do catálogo.
    const cat = (await app.inject({ method: 'GET', url: '/catalogo', headers: h })).json();
    const cal = cat.categorias[0].produtos.find((p: { nome: string }) => p.nome === 'Calabresa');
    expect(cal.variacoes.map((v: { tamanho: { nome: string } }) => v.tamanho.nome)).toEqual(['Grande']);
  });
});

describe('estrutura do catálogo pela tela (pendência da etapa 5)', () => {
  it('lista tudo, com quantos produtos usam cada categoria e tamanho', async () => {
    const { estruturaDoCatalogo } = await import('../src/catalogo/estrutura.ts');
    const e = await estruturaDoCatalogo(db);
    expect(e.categorias.find((c) => c.id === ids.pizzas)).toMatchObject({ nome: 'Pizzas', produtos: 2, ativo: true });
    expect(e.tamanhos.find((t) => t.id === ids.g)?.produtos).toBeGreaterThanOrEqual(2);
    expect(e.complementos.find((c) => c.id === ids.borda)).toMatchObject({ tipo: 'borda', precos: expect.arrayContaining([{ tamanhoId: ids.g, centavos: 1000 }]) });
  });

  it('não desativa categoria nem tamanho em uso; renomeia e reordena', async () => {
    const { alterarCategoria, alterarTamanho } = await import('../src/catalogo/estrutura.ts');
    await expect(alterarCategoria(db, dono, ids.pizzas, { ativo: false })).rejects.toMatchObject({ code: 'categoria_em_uso' });
    await expect(alterarTamanho(db, dono, ids.g, { ativo: false })).rejects.toMatchObject({ code: 'tamanho_em_uso' });
    expect(await alterarCategoria(db, dono, ids.bebidas, { nome: 'Bebidas geladas', ordem: 5 })).toMatchObject({ nome: 'Bebidas geladas', ordem: 5 });
    expect(await alterarTamanho(db, dono, ids.m, { fatias: 4 })).toMatchObject({ fatias: 4 });
  });

  it('troca preço e categorias da borda e vale no pedido; acabou, sai do pedido', async () => {
    const { alterarComplemento, definirDisponivelComplemento } = await import('../src/catalogo/estrutura.ts');
    await alterarComplemento(db, dono, ids.borda, { nome: 'Catupiry', precos: [{ tamanhoId: ids.m, centavos: 900 }, { tamanhoId: ids.g, centavos: 1200 }], categorias: [ids.pizzas], ativo: true });
    const comBorda = await calcularItem(db, { canal: 'salao', sabores: [ids.calabresa], tamanhoId: ids.g, complementos: [ids.borda] }, noite);
    const semBorda = await calcularItem(db, { canal: 'salao', sabores: [ids.calabresa], tamanhoId: ids.g }, noite);
    expect(comBorda.unitario - semBorda.unitario).toBe(1200);
    await definirDisponivelComplemento(db, dono, ids.borda, false);
    await expect(calcularItem(db, { canal: 'salao', sabores: [ids.calabresa], tamanhoId: ids.g, complementos: [ids.borda] }, noite)).rejects.toMatchObject({ code: 'indisponivel' });
  });

  it('sem "Alterar preços" não muda a estrutura', async () => {
    const { alterarCategoria } = await import('../src/catalogo/estrutura.ts');
    const camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
    await expect(alterarCategoria(db, camila, ids.bebidas, { nome: 'X' })).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('tamanhos por categoria (CAT-001)', () => {
  it('cada categoria tem os seus tamanhos; a marmita tem tamanho sem meio a meio', async () => {
    const { estruturaDoCatalogo, definirTamanhosDaCategoria } = await import('../src/catalogo/estrutura.ts');
    // A primeira pizza com tamanhos liga os tamanhos dela na categoria.
    expect((await estruturaDoCatalogo(db)).categorias.find((c) => c.id === ids.pizzas)?.tamanhos).toEqual([ids.m, ids.g]);

    const almoco = await criarCategoria(db, dono, { nome: 'Almoço', ordem: 3 });
    const individual = await criarTamanho(db, dono, { nome: 'Individual', ordem: 10 });
    const reforcada = await criarTamanho(db, dono, { nome: 'Reforçada', ordem: 11 });
    await definirTamanhosDaCategoria(db, dono, almoco.id, { tamanhos: [individual.id, reforcada.id] });
    const marmita = await criarProduto(db, dono, {
      categoriaId: almoco.id,
      nome: 'Marmita de frango',
      tipo: 'tamanhos',
      precos: [
        { tamanhoId: individual.id, centavos: 2200 },
        { tamanhoId: reforcada.id, centavos: 2800 },
      ],
    });
    const cat = await montarCatalogo(db, { canal: 'balcao', instante: noite });
    expect(cat.categorias.find((c) => c.id === almoco.id)?.tamanhos).toEqual([individual.id, reforcada.id]);

    // Tamanho de outra categoria é recusado, no cadastro e ao trocar de categoria.
    await expect(
      criarProduto(db, dono, { categoriaId: almoco.id, nome: 'Marmita de carne', tipo: 'tamanhos', precos: [{ tamanhoId: ids.g, centavos: 3000 }] }),
    ).rejects.toMatchObject({ code: 'tamanho_fora_da_categoria', message: 'Grande não é tamanho de Almoço: escolha em Categorias e tamanhos' });
    await expect(alterarProduto(db, dono, ids.calabresa, { categoriaId: almoco.id })).rejects.toMatchObject({ code: 'tamanho_fora_da_categoria' });

    // No pedido: tamanho obrigatório e nada de meio a meio.
    expect((await calcularItem(db, { canal: 'balcao', sabores: [marmita.id], tamanhoId: reforcada.id }, noite)).descricao).toBe('Marmita de frango, Reforçada');
    await expect(calcularItem(db, { canal: 'balcao', sabores: [marmita.id] }, noite)).rejects.toMatchObject({ code: 'tamanho_obrigatorio', message: 'Escolha o tamanho de Marmita de frango' });
    await expect(calcularItem(db, { canal: 'balcao', sabores: [marmita.id, marmita.id], tamanhoId: individual.id }, noite)).rejects.toMatchObject({ code: 'meio_a_meio_invalido' });

    // Tirar da categoria um tamanho com preço em produto ativo é recusado.
    await expect(definirTamanhosDaCategoria(db, dono, almoco.id, { tamanhos: [individual.id] })).rejects.toMatchObject({
      code: 'tamanho_em_uso',
      message: 'Marmita de frango ainda tem preço em Reforçada: tire o preço antes',
    });
  });

  it('bebida com embalagens: um produto, um preço em cada', async () => {
    const { definirTamanhosDaCategoria } = await import('../src/catalogo/estrutura.ts');
    const lata = await criarTamanho(db, dono, { nome: 'Lata 350 ml', ordem: 20 });
    const dois = await criarTamanho(db, dono, { nome: 'Garrafa 2 L', ordem: 21 });
    await definirTamanhosDaCategoria(db, dono, ids.bebidas, { tamanhos: [lata.id, dois.id] });
    const guarana = await criarProduto(db, dono, {
      categoriaId: ids.bebidas,
      nome: 'Guaraná',
      tipo: 'tamanhos',
      precos: [
        { tamanhoId: lata.id, centavos: 600 },
        { tamanhoId: dois.id, centavos: 1200 },
      ],
    });
    expect((await calcularItem(db, { canal: 'balcao', sabores: [guarana.id], tamanhoId: lata.id }, noite)).unitario).toBe(600);
    // Bebida não vai para a cozinha, como antes (PED-005).
    expect((await db.selectFrom('produto').select('vai_cozinha').where('id', '=', guarana.id).executeTakeFirstOrThrow()).vai_cozinha).toBe(false);
  });
});

describe('promoções: dias da semana, editar e manter (PRC-004)', () => {
  // noite = sexta 27/11/2026; sábado seguinte para comparar.
  const sabado = new Date('2026-11-28T23:30:00Z');
  const coca = (instante: Date) => calcularItem(db, { canal: 'balcao', sabores: [ids.coca] }, instante).then((r) => r.unitario);
  // Função: os ids só existem depois do beforeEach.
  const sexta = () => ({ nome: 'Sexta da Coca', tipo: 'preco_fixo' as const, valor: 1000, inicio: '2026-11-01', diasSemana: [5], canais: ['balcao' as const], alvos: [{ produtoId: ids.coca }] });

  it('vale só no dia da semana; editar muda dali em diante; encerrar para na hora', async () => {
    const { id } = await criarPromocao(db, dono, { ...sexta(), alvos: [{ produtoId: ids.coca }] });
    expect(await coca(noite)).toBe(1000);
    expect(await coca(sabado)).toBe(1400);
    await alterarPromocao(db, dono, id, { ...sexta(), valor: 900, diasSemana: [5, 6], alvos: [{ produtoId: ids.coca }] });
    expect(await coca(noite)).toBe(900);
    expect(await coca(sabado)).toBe(900);
    await encerrarPromocao(db, dono, id, sabado);
    expect(await coca(sabado)).toBe(1400);
  });

  it('excluir só rascunho ou promoção que nunca entrou em pedido', async () => {
    const usada = await criarPromocao(db, dono, { ...sexta(), alvos: [{ produtoId: ids.coca }] });
    await criarPedido(db, dono, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [ids.coca] }] }, noite);
    await expect(excluirPromocao(db, dono, usada.id)).rejects.toMatchObject({ code: 'promocao_usada' });
    const nova = await criarPromocao(db, dono, { ...sexta(), nome: 'Outra', alvos: [{ produtoId: ids.calabresa }] });
    await excluirPromocao(db, dono, nova.id);
    expect((await db.selectFrom('promocao').select('nome').execute()).map((p) => p.nome)).toEqual(['Sexta da Coca']);
  });
});


it('preserva o bloqueio por sabor ao atualizar preços e religar o produto', async () => {
  const precos = ['Limão', 'Laranja'].map((sabor) => ({ sabor, tamanhoId: ids.g, centavos: 800 }));
  const p = await criarProduto(db, dono, { categoriaId: ids.bebidas, nome: 'Dolly', tipo: 'tamanhos', precos });
  const variacoes = db.selectFrom('variacao').select('id').where('produto_id', '=', p.id);
  const limao = await variacoes.where('sabor', '=', 'Limão').executeTakeFirstOrThrow();
  const laranja = await variacoes.where('sabor', '=', 'Laranja').executeTakeFirstOrThrow();
  await definirDisponivel(db, dono, p.id, false, limao.id);
  await definirPrecos(db, dono, p.id, precos);
  await definirDisponivel(db, dono, p.id, false);
  await definirDisponivel(db, dono, p.id, true);
  const item = { canal: 'balcao' as const, sabores: [p.id], tamanhoId: ids.g };
  await expect(calcularItem(db, item, noite)).rejects.toMatchObject({ code: 'sem_preco' });
  await expect(calcularItem(db, { ...item, variacaoId: limao.id }, noite)).rejects.toMatchObject({ code: 'indisponivel' });
  expect((await calcularItem(db, { ...item, variacaoId: laranja.id }, noite)).descricao).toContain('Laranja');
});
