import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { abrirCaixa, situacaoDoCaixa } from '../src/caixa/caixa.ts';
import {
  comprarNaHora,
  contarEstoque,
  criarFornecedor,
  criarItemEstoque,
  detalharCompra,
  listarEstoque,
  listarFornecedores,
  receberCompra,
  registrarCompra,
  registrarPerda,
  resolverPendenciaFornecedor,
} from '../src/compras/compras.ts';
import { createDb } from '../src/db/index.ts';
import { listarContasPagar } from '../src/financeiro/financeiro.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let gerente: Ator;
let rafael: Ator;
let camila: Ator;
let serra: string;
let coca: string;
let n = 0;
const chave = () => `com-${++n}-${Date.now()}`;

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  gerente = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Vanessa G', cargo: 'Gerente', perfil: 'gerente' })).pessoa.id);
  rafael = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Rafael', cargo: 'Caixa', perfil: 'caixa' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
  serra = (await criarFornecedor(db, dono, { nome: 'Distribuidora Serra Bebidas', documento: '12.345.678/0001-90' })).id;
  coca = (await criarItemEstoque(db, gerente, { nome: 'Coca-Cola 2 L', categoria: 'bebida', unidade: 'un', minimo: 12000 })).id;
});

/** Nota de 10 unidades a R$ 7,20 = R$ 72,00, em 2 parcelas. */
const nota = (extra: Partial<Parameters<typeof registrarCompra>[2]> = {}) => ({
  fornecedorId: serra,
  numeroNota: '4907',
  chaveNfe: '3126 1112 3456 7800 0190 5500 1000 0049 0710 0000 4907',
  emitidaEm: '2026-11-28',
  categoria: 'Bebidas',
  itens: [{ descricao: 'Refrigerante cola 2 L', itemEstoqueId: coca, unidadeCompra: 'un', quantidade: 10_000, fator: 1000, total: 7200 }],
  parcelas: [
    { valor: 3600, vencimento: '2026-12-14' },
    { valor: 3600, vencimento: '2026-12-28' },
  ],
  ...extra,
});

describe('compra e recebimento (FIN-018, C-Q05)', () => {
  it('registrar a compra não muda o estoque; só o recebimento conferido muda (critério 10)', async () => {
    const { id } = await registrarCompra(db, gerente, nota());
    expect((await listarEstoque(db, gerente, [coca]))[0]!.saldo).toBe(0);
    const contas = (await listarContasPagar(db, dono)).filter((c) => c.fornecedor === 'Distribuidora Serra Bebidas');
    expect(contas.map((c) => [c.valor, c.vencimento, c.parcela])).toEqual([
      [3600, '2026-12-14', 1],
      [3600, '2026-12-28', 2],
    ]);
    const det = await detalharCompra(db, gerente, id);
    await receberCompra(db, gerente, id, { itens: [{ compraItemId: det.itens[0]!.id, recebido: 10_000 }] });
    expect((await listarEstoque(db, gerente, [coca]))[0]).toMatchObject({ saldo: 10_000, custoMedio: 720 });
  });

  it('nota de 10 com 8 recebidas: conta pelo valor da nota, entram 8 e fica pendência de 2 (critério 27)', async () => {
    const { id } = await registrarCompra(db, gerente, nota());
    const det = await detalharCompra(db, gerente, id);
    const r = await receberCompra(db, gerente, id, { itens: [{ compraItemId: det.itens[0]!.id, recebido: 8_000 }] });
    expect(r.pendencias).toBe(1);
    expect((await listarEstoque(db, gerente, [coca]))[0]!.saldo).toBe(8_000);
    const depois = await detalharCompra(db, gerente, id);
    expect(depois.contas.reduce((t, c) => t + c.valor, 0)).toBe(7200);
    expect(depois.pendencias).toMatchObject([{ quantidade: 2_000, valor: 1440, resolucao: null }]);
    const [f] = await listarFornecedores(db, gerente);
    expect(f!.pendencias).toMatchObject([{ nota: '4907', valor: 1440 }]);
    await resolverPendenciaFornecedor(db, gerente, depois.pendencias[0]!.id, { resolucao: 'abatimento', observacao: 'desconto no próximo boleto' });
    expect((await listarFornecedores(db, gerente))[0]!.pendencias).toHaveLength(0);
  });

  it('a mesma NF-e não entra duas vezes; parcelas precisam somar a nota; conferir de novo é recusado', async () => {
    const { id } = await registrarCompra(db, gerente, nota());
    await expect(registrarCompra(db, gerente, nota())).rejects.toMatchObject({ code: 'nota_repetida' });
    await expect(registrarCompra(db, gerente, nota({ chaveNfe: null, parcelas: [{ valor: 7000, vencimento: '2026-12-14' }] }))).rejects.toThrow(/somar o total/);
    const det = await detalharCompra(db, gerente, id);
    await receberCompra(db, gerente, id, { itens: [{ compraItemId: det.itens[0]!.id, recebido: 10_000 }] });
    await expect(receberCompra(db, gerente, id, { itens: [{ compraItemId: det.itens[0]!.id, recebido: 10_000 }] })).rejects.toMatchObject({ code: 'ja_recebida' });
  });

  it('item novo da nota precisa ser ligado a um item do estoque antes de receber', async () => {
    const { id } = await registrarCompra(db, gerente, nota({ chaveNfe: null, itens: [{ descricao: 'Suco de laranja 1 L', unidadeCompra: 'un', quantidade: 24_000, fator: 1000, total: 7200 }] }));
    const det = await detalharCompra(db, gerente, id);
    await expect(receberCompra(db, gerente, id, { itens: [{ compraItemId: det.itens[0]!.id, recebido: 24_000 }] })).rejects.toMatchObject({ code: 'item_sem_vinculo' });
    const suco = await criarItemEstoque(db, gerente, { nome: 'Suco de laranja 1 L', categoria: 'bebida', unidade: 'un' });
    await receberCompra(db, gerente, id, { itens: [{ compraItemId: det.itens[0]!.id, recebido: 24_000, itemEstoqueId: suco.id }] });
    expect((await listarEstoque(db, gerente, [suco.id]))[0]!.saldo).toBe(24_000);
  });

  it('compra por embalagem vira unidade base; custo médio ponderado só sobre o recebido (FIN-026, FIN-027)', async () => {
    // 2 fardos de 6 a R$ 36,00 o fardo: 12 unidades a R$ 6,00.
    const { id } = await registrarCompra(db, gerente, nota({ chaveNfe: null, itens: [{ descricao: 'Cola fardo', itemEstoqueId: coca, unidadeCompra: 'fardo', quantidade: 2_000, fator: 6_000, total: 7200 }] }));
    let det = await detalharCompra(db, gerente, id);
    await receberCompra(db, gerente, id, { itens: [{ compraItemId: det.itens[0]!.id, recebido: 12_000 }] });
    // Segunda compra: 12 a R$ 8,00. Média (12×6 + 12×8) / 24 = R$ 7,00.
    const outra = await registrarCompra(db, gerente, nota({ chaveNfe: null, numeroNota: '5000', itens: [{ descricao: 'Cola', itemEstoqueId: coca, unidadeCompra: 'un', quantidade: 12_000, fator: 1000, total: 9600 }], parcelas: [{ valor: 9600, vencimento: '2026-12-20' }] }));
    det = await detalharCompra(db, gerente, outra.id);
    await receberCompra(db, gerente, outra.id, { itens: [{ compraItemId: det.itens[0]!.id, recebido: 12_000 }] });
    expect((await listarEstoque(db, gerente, [coca]))[0]).toMatchObject({ saldo: 24_000, custoMedio: 700 });
  });
});

describe('estoque (FIN-020 a FIN-022)', () => {
  it('contagem registra esperado, contado e diferença; perda com motivo; alerta de mínimo', async () => {
    let item = await contarEstoque(db, gerente, coca, 9_000);
    expect(item).toMatchObject({ saldo: 9_000, abaixoDoMinimo: true, ultimaContagem: { por: 'Vanessa G' } });
    item = await registrarPerda(db, gerente, coca, 1_000, 'garrafa quebrou');
    item = await contarEstoque(db, gerente, coca, 6_000);
    expect(item.saldo).toBe(6_000);
    expect(item.movimentos.map((m) => [m.tipo, m.quantidade])).toEqual([
      ['contagem', -2_000],
      ['perda', -1_000],
      ['contagem', 9_000],
    ]);
    // Contar de novo o mesmo número não muda o saldo.
    expect((await contarEstoque(db, gerente, coca, 6_000)).saldo).toBe(6_000);
  });

  it('nome repetido é recusado; atendente não mexe no estoque (critério 12)', async () => {
    await expect(criarItemEstoque(db, gerente, { nome: 'coca-cola 2 l', categoria: 'bebida', unidade: 'un' })).rejects.toMatchObject({ code: 'nome_repetido' });
    await expect(contarEstoque(db, camila, coca, 1)).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(listarEstoque(db, camila)).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('fornecedores (FIN-030)', () => {
  it('CNPJ único quando informado; nome parecido pede confirmação', async () => {
    await expect(criarFornecedor(db, dono, { nome: 'Outra', documento: '12345678000190' })).rejects.toMatchObject({ code: 'documento_repetido' });
    await expect(criarFornecedor(db, dono, { nome: 'Serra Bebidas' })).rejects.toMatchObject({ code: 'nome_parecido' });
    await expect(criarFornecedor(db, dono, { nome: 'Serra Bebidas', confirmarParecido: true })).resolves.toBeTruthy();
    await expect(criarFornecedor(db, dono, { nome: 'X', documento: '123' })).rejects.toThrow(/CNPJ/);
  });

  it('compra paga na hora pelo caixa sai da gaveta e aparece no fornecedor', async () => {
    const horti = (await criarFornecedor(db, dono, { nome: 'Hortifrúti Central' })).id;
    await expect(comprarNaHora(db, rafael, { chave: chave(), fornecedorId: horti, valor: 13400, descricao: 'Tomate e cebola', categoria: 'Alimentos', origem: 'caixa' })).rejects.toMatchObject({ code: 'caixa_fechado' });
    await abrirCaixa(db, rafael, { periodo: 'dia', fundoContado: 20000 });
    await comprarNaHora(db, rafael, { chave: chave(), fornecedorId: horti, valor: 13400, descricao: 'Tomate e cebola', categoria: 'Alimentos', origem: 'caixa' });
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(20000 - 13400);
    const f = (await listarFornecedores(db, dono)).find((x) => x.id === horti)!;
    expect(f).toMatchObject({ emAberto: 0, historico: [{ titulo: 'Tomate e cebola', forma: 'Dinheiro do caixa', valor: 13400 }] });
    await expect(comprarNaHora(db, camila, { chave: chave(), fornecedorId: horti, valor: 100, descricao: 'x', categoria: 'Alimentos', origem: 'caixa' })).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});
