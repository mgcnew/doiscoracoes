import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { cardapioPublico, criarPedidoDoCardapio, definirHorarios } from '../src/cardapio/cardapio.ts';
import type { Horarios } from '../src/cardapio/horarios.ts';
import { alterarProduto, criarCategoria, criarProduto } from '../src/catalogo/catalogo.ts';
import { contarEstoque, criarItemEstoque, definirValidade, listarEstoque } from '../src/compras/compras.ts';
import { controlarNoEstoque, produtosSemControle } from '../src/estoque/itens.ts';
import { definirEstoque } from '../src/configuracoes/parametros.ts';
import { createDb } from '../src/db/index.ts';
import { situacaoDosRepasses } from '../src/financeiro/repasses.ts';
import { buscarConta } from '../src/pagamentos/pagamentos.ts';
import { cancelarItem, cancelarPedido, criarPedido, mudarEtapa } from '../src/pedidos/pedidos.ts';
import { painel } from '../src/relatorios/relatorios.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

// Quarta, 02/12/2026, 20h em São Paulo.
const quartaNoite = new Date('2026-12-02T23:00:00Z');
const H: Horarios = { turnos: [{ id: 'noite', nome: 'Noite', inicio: '18:00', fim: '23:59' }], dias: { '3': ['noite'] }, especiais: [] };

let dono: Ator;
let gerente: Ator;
let camila: Ator;
let coca: string;
let fardo: string;
let item: string;
let n = 0;
const chave = () => `estoque-${++n}-${Date.now()}-abcdef`;

const saldo = async () => (await listarEstoque(db, dono, [item]))[0]!.saldo;

beforeEach(async () => {
  await limparBanco(db);
  await db.updateTable('parametro').set({ valor: 'true' }).where('chave', '=', 'estoque_protecao_cardapio').execute();
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  gerente = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Vanessa G', cargo: 'Gerente', perfil: 'gerente' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
  item = (await criarItemEstoque(db, dono, { nome: 'Coca-Cola 2 L', categoria: 'bebida', unidade: 'un' })).id;
  await contarEstoque(db, dono, item, 5000);
  const bebidas = await criarCategoria(db, dono, { nome: 'Bebidas' });
  coca = (await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Coca-Cola 2 L', tipo: 'item', controlaEstoque: true, estoqueItemId: item, precos: [{ tamanhoId: null, centavos: 1400 }] })).id;
  fardo = (await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Fardo Coca 2 L', tipo: 'item', controlaEstoque: true, estoqueItemId: item, estoqueQuantidade: 6000, precos: [{ tamanhoId: null, centavos: 7800 }] })).id;
});

const balcao = (com: Ator, itens: Array<{ quantidade: number; sabores: string[] }>, extra = {}) => criarPedido(db, com, { canal: 'balcao', itens, ...extra }, quartaNoite);

describe('baixa automática pela venda (C-12)', () => {
  it('baixa N unidades ao enviar; cancelar item e pedido devolvem', async () => {
    const p = await balcao(camila, [{ quantidade: 2, sabores: [coca] }]);
    expect(await saldo()).toBe(3000);
    await cancelarItem(db, dono, p.id, p.itens[0]!.id, 1, 'Cliente desistiu');
    expect(await saldo()).toBe(4000);
    await cancelarPedido(db, dono, p.id, 'Devolvido');
    expect(await saldo()).toBe(5000);
    const movs = (await listarEstoque(db, dono, [item]))[0]!.movimentos;
    expect(movs.filter((m) => m.tipo === 'venda').map((m) => m.quantidade)).toEqual(expect.arrayContaining([-2000, 1000, 1000]));
  });

  it('venda interna sem saldo segue, com aviso na linha do tempo (C-Q11)', async () => {
    const p = await balcao(camila, [{ quantidade: 1, sabores: [fardo] }]);
    expect(await saldo()).toBe(-1000);
    expect(p.eventos.some((e) => e.evento.startsWith('Vendido sem saldo no estoque'))).toBe(true);
  });

  it('pedido do cardápio só baixa quando a equipe confirma', async () => {
    await definirHorarios(db, dono, H);
    const r = await criarPedidoDoCardapio(db, { chave: chave(), modo: 'retirada', nome: 'Luciana', telefone: '(35) 99812-4470', pagamento: 'pix', itens: [{ quantidade: 1, sabores: [coca] }] }, quartaNoite);
    expect(await saldo()).toBe(5000);
    const id = (await db.selectFrom('pedido').select('id').where('numero', '=', r.numero).executeTakeFirstOrThrow()).id;
    await mudarEtapa(db, camila, id, 'preparo');
    expect(await saldo()).toBe(4000);
  });

  it('alterar o produto sem mandar o controle não o desliga', async () => {
    await alterarProduto(db, dono, coca, { nome: 'Coca 2 L' });
    const p = await db.selectFrom('produto').select(['controla_estoque', 'estoque_item_id', 'turnos']).where('id', '=', coca).executeTakeFirstOrThrow();
    expect(p).toMatchObject({ controla_estoque: true, estoque_item_id: item, turnos: ['almoco', 'noite'] });
  });
});

describe('proteção do cardápio público (C-Q11)', () => {
  it('sem saldo para uma unidade, aparece indisponível e o pedido é recusado sem gastar número', async () => {
    await definirHorarios(db, dono, H);
    const produtoNoCardapio = async (id: string) => (await cardapioPublico(db, 'retirada', quartaNoite)).catalogo.categorias.flatMap((c) => c.produtos).find((p) => p.id === id)!;
    expect((await produtoNoCardapio(coca)).disponivel).toBe(true);
    expect((await produtoNoCardapio(fardo)).disponivel).toBe(false);
    const antes = (await db.selectFrom('contador').select('valor').where('nome', '=', 'pedido').executeTakeFirstOrThrow()).valor;
    await expect(
      criarPedidoDoCardapio(db, { chave: chave(), modo: 'retirada', nome: 'Luciana', telefone: '(35) 99812-4470', pagamento: 'pix', itens: [{ quantidade: 6, sabores: [coca] }] }, quartaNoite),
    ).rejects.toMatchObject({ code: 'sem_estoque' });
    expect((await db.selectFrom('contador').select('valor').where('nome', '=', 'pedido').executeTakeFirstOrThrow()).valor).toBe(antes);
    // Desligada pelos proprietários, o cardápio volta a mostrar.
    await expect(definirEstoque(db, gerente, { protecaoCardapio: false, avisoValidadeDias: 3 })).rejects.toMatchObject({ code: 'sem_permissao' });
    await definirEstoque(db, dono, { protecaoCardapio: false, avisoValidadeDias: 3 });
    expect((await produtoNoCardapio(fardo)).disponivel).toBe(true);
  });
});

describe('validade (FIN-024)', () => {
  it('avisa 3 dias antes e depois de vencer, sem bloquear a venda', async () => {
    await definirValidade(db, dono, item, '2026-12-04');
    expect((await listarEstoque(db, dono, [item], quartaNoite))[0]!.validadeSituacao).toBe('perto');
    expect((await painel(db, dono, 'hoje', quartaNoite)).alertas.map((a) => a.tipo)).toContain('validade');
    await definirValidade(db, dono, item, '2026-12-01');
    expect((await listarEstoque(db, dono, [item], quartaNoite))[0]!.validadeSituacao).toBe('vencida');
    await expect(balcao(camila, [{ quantidade: 1, sabores: [coca] }])).resolves.toBeTruthy();
    await expect(definirValidade(db, camila, item, null)).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('consumo de funcionário (C-Q14)', () => {
  it('pedido de balcão vira débito do funcionário, quita a conta, baixa estoque e não tem serviço', async () => {
    await expect(balcao(camila, [{ quantidade: 1, sabores: [coca] }], { consumoFuncionarioId: gerente.id })).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(balcao(gerente, [{ quantidade: 1, sabores: [coca] }], { consumoFuncionarioId: gerente.id })).rejects.toMatchObject({ code: 'consumo_proprio' });
    const p = await balcao(gerente, [{ quantidade: 2, sabores: [coca] }], { consumoFuncionarioId: camila.id });
    expect(p).toMatchObject({ consumoDe: 'Camila', servico: 0, total: 2800, pago: 2800 });
    expect(await saldo()).toBe(3000);
    expect((await buscarConta(db, { tipo: 'pedido', id: p.id })).falta).toBe(0);
    const deve = async () => (await situacaoDosRepasses(db, dono)).adiantamentos.find((a) => a.nome === 'Camila')?.saldo ?? 0;
    expect(await deve()).toBe(2800);
    await cancelarItem(db, dono, p.id, p.itens[0]!.id, 1, 'Só uma');
    expect(await deve()).toBe(1400);
    await cancelarPedido(db, dono, p.id, 'Desistiu');
    expect(await deve()).toBe(0);
    expect(await saldo()).toBe(5000);
  });
});

describe('produtos no estoque (EST-002)', () => {
  it('ligar o controle sem escolher item cria o item com o nome do produto; o lote liga vários; pizza fica de fora', async () => {
    const bebidas = await criarCategoria(db, dono, { nome: 'Bebidas geladas' });
    const pizzas = await criarCategoria(db, dono, { nome: 'Pizzas' });
    const guarana = await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Guaraná 2 L', tipo: 'item', controlaEstoque: true, precos: [{ tamanhoId: null, centavos: 1200 }] });
    const item = (await listarEstoque(db, dono)).find((i) => i.nome === 'Guaraná 2 L');
    expect(item).toMatchObject({ categoria: 'bebida', unidade: 'un' });
    const suco = await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Suco de laranja', tipo: 'item', precos: [{ tamanhoId: null, centavos: 900 }] });
    const agua = await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Água sem gás', tipo: 'item', precos: [{ tamanhoId: null, centavos: 400 }] });
    await criarProduto(db, dono, { categoriaId: pizzas.id, nome: 'Mussarela', tipo: 'pizza', precos: [] }).catch(() => undefined);
    const sem = (await produtosSemControle(db)).map((p) => p.nome);
    expect(sem).toContain('Suco de laranja');
    expect(sem).not.toContain('Guaraná 2 L');
    expect(sem).not.toContain('Mussarela');
    await expect(controlarNoEstoque(db, camila, [suco.id])).rejects.toMatchObject({ code: 'sem_permissao' });
    expect(await controlarNoEstoque(db, dono, [suco.id, agua.id, guarana.id])).toEqual({ ligados: 2 });
    expect((await listarEstoque(db, dono)).map((i) => i.nome)).toEqual(expect.arrayContaining(['Suco de laranja', 'Água sem gás', 'Guaraná 2 L']));
    // Editar: ligar o controle sem item também cria.
    const cerveja = await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Cerveja 600 ml', tipo: 'item', precos: [{ tamanhoId: null, centavos: 1490 }] });
    await alterarProduto(db, dono, cerveja.id, { controlaEstoque: true });
    expect((await listarEstoque(db, dono)).some((i) => i.nome === 'Cerveja 600 ml')).toBe(true);
  });
});

