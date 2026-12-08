import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { abrirCaixa, situacaoDoCaixa } from '../src/caixa/caixa.ts';
import { criarCategoria, criarProduto } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import {
  ajustarSaldo,
  cancelarContaPagar,
  editarContaPagar,
  criarContaFinanceira,
  criarContaPagar,
  definirBancoDaConta,
  desfazerPagamentoConta,
  informarSaldo,
  listarContasFinanceiras,
  listarContasPagar,
  listarContasReceber,
  pagarContaPagar,
  receberContaReceber,
  resumoDespesas,
  retiradaPessoal,
  transferir,
} from '../src/financeiro/financeiro.ts';
import { dividirParcelas } from '../src/financeiro/parcelas.ts';
import { buscarConta, converterEmFiado, receberPagamento } from '../src/pagamentos/pagamentos.ts';
import { cadastrarCliente } from '../src/clientes/clientes.ts';
import { criarPedido, mesas, mudarEtapa } from '../src/pedidos/pedidos.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let rafael: Ator;
let camila: Ator;
let gerente: Ator;
let prato: string;
let n = 0;
const chave = () => `fin-${++n}-${Date.now()}`;
const agora = new Date('2026-12-02T15:00:00Z');

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  rafael = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Rafael', cargo: 'Caixa', perfil: 'caixa' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
  gerente = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Joana', cargo: 'Gerente', perfil: 'gerente', permissoes: ['fin_ver', 'cx_despesa', 'cx_proprio', 'ped_criar'] })).pessoa.id);
  const cat = await criarCategoria(db, dono, { nome: 'Pratos' });
  prato = (await criarProduto(db, dono, { categoriaId: cat.id, nome: 'Rodízio', tipo: 'item', precos: [{ tamanhoId: null, centavos: 10000 }] })).id;
});

const principal = async (saldo = 100000) => (await criarContaFinanceira(db, dono, { nome: 'Conta principal', tipo: 'banco', saldoInicial: saldo, saldoInicialEm: '2026-12-01', recebePix: true })).id;

describe('parcelas (C-Q08, critério 26)', () => {
  it('R$ 100,00 em 3 a partir de 31/01: 33,33 + 33,33 + 33,34; 31/01, 28/02 e 31/03', () => {
    expect(dividirParcelas(10000, 3, '2027-01-31')).toEqual([
      { valor: 3333, vencimento: '2027-01-31' },
      { valor: 3333, vencimento: '2027-02-28' },
      { valor: 3334, vencimento: '2027-03-31' },
    ]);
    expect(dividirParcelas(10000, 2, '2028-01-31')[1]!.vencimento).toBe('2028-02-29');
    expect(dividirParcelas(5000, 2, '2026-12-15').map((p) => p.vencimento)).toEqual(['2026-12-15', '2027-01-15']);
  });
});

describe('contas a pagar (FIN-017)', () => {
  it('pagar R$ 100 de R$ 300 deixa R$ 200 em aberto, ainda pendente (critério 13)', async () => {
    const conta = await principal();
    const [c] = await criarContaPagar(db, gerente, { fornecedor: 'Laticínios Bom Pasto', categoria: 'Alimentos', valor: 30000, vencimento: '2026-12-10' }, agora);
    const depois = await pagarContaPagar(db, gerente, c!.id, { chave: chave(), valor: 10000, pagoEm: '2026-12-02', origem: 'conta', contaId: conta }, agora);
    expect(depois).toMatchObject({ valor: 30000, pago: 10000, restante: 20000, quitadaEm: null });
    expect((await listarContasPagar(db, gerente, agora)).map((x) => x.id)).toContain(c!.id);
    await expect(pagarContaPagar(db, gerente, c!.id, { chave: chave(), valor: 20001, pagoEm: '2026-12-02', origem: 'conta', contaId: conta }, agora)).rejects.toMatchObject({ code: 'maior_que_restante' });
    const [cf] = await listarContasFinanceiras(db, gerente);
    expect(cf!.saldoCalculado).toBe(100000 - 10000);
  });

  it('vencida continua no total, destacada; parcelas saem do mesmo lançamento', async () => {
    const lista = await criarContaPagar(db, gerente, { fornecedor: 'Gás Fácil', categoria: 'Gás e energia', valor: 10000, vencimento: '2026-11-26', parcelas: 3 }, agora);
    expect(lista.map((c) => [c.parcela, c.valor, c.vencimento])).toEqual([
      [1, 3333, '2026-11-26'],
      [2, 3333, '2026-12-26'],
      [3, 3334, '2027-01-26'],
    ]);
    const abertas = await listarContasPagar(db, gerente, agora);
    expect(abertas.filter((c) => c.vencida).map((c) => c.parcela)).toEqual([1]);
    expect(abertas).toHaveLength(3);
  });

  it('conta igual pede confirmação; desfazer o pagamento reverte sem apagar; cancelar só sem pagamento', async () => {
    const conta = await principal();
    const [c] = await criarContaPagar(db, gerente, { fornecedor: 'Energia elétrica', categoria: 'Gás e energia', valor: 137855, vencimento: '2026-11-30' }, agora);
    await expect(criarContaPagar(db, gerente, { fornecedor: 'energia elétrica', categoria: 'Gás e energia', valor: 137855, vencimento: '2026-11-30' }, agora)).rejects.toMatchObject({
      code: 'possivel_duplicada',
    });
    const paga = await pagarContaPagar(db, gerente, c!.id, { chave: chave(), valor: 137855, pagoEm: '2026-12-01', origem: 'conta', contaId: conta }, agora);
    expect(paga.quitadaEm).toBe('2026-12-01');
    await expect(cancelarContaPagar(db, gerente, c!.id, 'engano')).rejects.toMatchObject({ code: 'com_pagamento' });
    const desfeita = await desfazerPagamentoConta(db, gerente, paga.pagamentos[0]!.id, 'paguei a conta errada', agora);
    expect(desfeita).toMatchObject({ pago: 0, restante: 137855 });
    expect(desfeita.pagamentos).toHaveLength(2);
    expect((await listarContasFinanceiras(db, gerente))[0]!.saldoCalculado).toBe(100000);
    await cancelarContaPagar(db, gerente, c!.id, 'lançada em dobro');
    expect((await listarContasPagar(db, gerente, agora)).find((x) => x.id === c!.id)).toBeUndefined();
  });

  it('corrigir conta: valor, vencimento e fornecedor mudam enquanto não paga; com pagamento, só desfazendo (FNC-003)', async () => {
    const conta = await principal();
    const [c] = await criarContaPagar(db, gerente, { fornecedor: 'Gas Facil', categoria: 'Gás e energia', valor: 64000, vencimento: '2026-12-10' }, agora);
    const certa = await editarContaPagar(db, gerente, c!.id, { fornecedor: 'Gás Fácil Distribuidora', valor: 46000, vencimento: '2026-12-12' }, agora);
    expect(certa).toMatchObject({ fornecedor: 'Gás Fácil Distribuidora', valor: 46000, restante: 46000, vencimento: '2026-12-12', categoria: 'Gás e energia' });
    const log = await db.selectFrom('auditoria').select(['antes', 'depois']).where('acao', '=', 'conta_pagar.editar').executeTakeFirstOrThrow();
    expect(log.antes).toMatchObject({ valor: 64000, fornecedor: 'Gas Facil' });
    await pagarContaPagar(db, gerente, c!.id, { chave: chave(), valor: 10000, pagoEm: '2026-12-02', origem: 'conta', contaId: conta }, agora);
    await expect(editarContaPagar(db, gerente, c!.id, { valor: 50000 }, agora)).rejects.toMatchObject({ code: 'com_pagamento' });
  });

  it('pagar pelo caixa sai da gaveta como despesa; recorrente gera o próximo mês ao quitar', async () => {
    await abrirCaixa(db, rafael, { periodo: 'dia', fundoContado: 50000 });
    const [c] = await criarContaPagar(db, gerente, { fornecedor: 'Internet e telefone', categoria: 'Aluguel e fixas', valor: 14990, vencimento: '2026-12-05', recorrente: true }, agora);
    await pagarContaPagar(db, gerente, c!.id, { chave: chave(), valor: 14990, pagoEm: '2026-12-02', origem: 'caixa' }, agora);
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(50000 - 14990);
    const proxima = (await listarContasPagar(db, gerente, agora)).find((x) => x.vencimento === '2027-01-05');
    expect(proxima).toMatchObject({ fornecedor: 'Internet e telefone', valor: 14990, restante: 14990 });
  });

  it('sem acesso ao financeiro é recusado (critério 12)', async () => {
    await expect(criarContaPagar(db, camila, { fornecedor: 'X', categoria: 'Outras', valor: 100, vencimento: '2026-12-10' })).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(listarContasFinanceiras(db, camila)).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('contas financeiras (FIN-012 a FIN-014)', () => {
  it('saldo calculado pelos lançamentos; informado fica ao lado; Pix de cliente cai na conta do Pix', async () => {
    const conta = await principal(50000);
    const reserva = (await criarContaFinanceira(db, dono, { nome: 'Conta reserva', tipo: 'banco', saldoInicial: 0, saldoInicialEm: '2026-12-01' })).id;
    await transferir(db, dono, { de: conta, para: reserva, valor: 20000 });
    await retiradaPessoal(db, dono, { contaId: reserva, pessoaId: dono.id, valor: 5000, motivo: 'pró-labore' });
    await ajustarSaldo(db, dono, conta, { valor: -100, motivo: 'tarifa do banco' });
    await informarSaldo(db, gerente, conta, 29000);
    const p = await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [prato] }] });
    await receberPagamento(db, camila, { tipo: 'pedido', id: p.id }, { chave: chave(), meio: 'pix', valor: 10000 });
    const [a, b] = await listarContasFinanceiras(db, gerente);
    expect(a).toMatchObject({ nome: 'Conta principal', saldoCalculado: 50000 - 20000 - 100 + 10000, ultimoInformado: { valor: 29000, por: 'Joana' } });
    expect(b).toMatchObject({ nome: 'Conta reserva', saldoCalculado: 15000 });
    expect(a!.extrato.map((l) => l.descricao)).toContain('Pix de cliente');
  });

  it('só os proprietários criam conta, transferem, ajustam e fazem retirada', async () => {
    await expect(criarContaFinanceira(db, gerente, { nome: 'X', tipo: 'banco', saldoInicial: 0, saldoInicialEm: '2026-12-01' })).rejects.toMatchObject({ code: 'sem_permissao' });
    const conta = await principal();
    await expect(ajustarSaldo(db, gerente, conta, { valor: 100, motivo: 'x' })).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(retiradaPessoal(db, dono, { contaId: conta, pessoaId: gerente.id, valor: 100, motivo: 'x' })).rejects.toMatchObject({ code: 'pessoa_invalida' });
  });
});

describe('fiado (FIN-004, FIN-005, critério 9)', () => {
  it('converter o saldo da mesa em recebível fecha a comanda sem criar pagamento', async () => {
    const p = await criarPedido(db, camila, { canal: 'salao', mesa: 4, itens: [{ quantidade: 1, sabores: [prato] }] });
    await mudarEtapa(db, camila, p.id, 'pronto');
    const ref = { tipo: 'comanda' as const, id: p.comandaId! };
    await receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 3000 });
    const { id: antonio } = await cadastrarCliente(db, dono, { nome: 'Seu Antônio', telefone: '35 99999-0000' });
    // CLI-002: quem não vê as restrições completas (o caixa) não deixa no fiado.
    await expect(converterEmFiado(db, rafael, ref, { clienteId: antonio })).rejects.toMatchObject({ code: 'sem_permissao' });
    const conta = await converterEmFiado(db, dono, ref, { clienteId: antonio, vencimento: '2026-12-10' });
    expect(conta).toMatchObject({ falta: 0, fiado: 8000, totalPago: 3000 });
    expect(conta.fechadaEm).not.toBeNull();
    expect(conta.pagamentos).toHaveLength(1);
    expect((await mesas(db)).find((m) => m.mesa === 4)!.comandaId).toBeNull();
    const [r] = await listarContasReceber(db, gerente, agora);
    expect(r).toMatchObject({ cliente: 'Seu Antônio', valor: 8000, restante: 8000, autorizadoPor: 'Valdeci' });
  });

  it('recebimento parcial: dinheiro no caixa, Pix na conta; sem passar do que falta (FIN-006)', async () => {
    const conta = await principal(0);
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    const p = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Dona Cida', itens: [{ quantidade: 1, sabores: [prato] }] });
    const { id: cida } = await cadastrarCliente(db, dono, { nome: 'Dona Cida' });
    await converterEmFiado(db, dono, { tipo: 'pedido', id: p.id }, { clienteId: cida });
    const [r] = await listarContasReceber(db, gerente, agora);
    await receberContaReceber(db, rafael, r!.id, { chave: chave(), valor: 4000, meio: 'dinheiro' });
    await expect(receberContaReceber(db, rafael, r!.id, { chave: chave(), valor: 1000, meio: 'pix' })).rejects.toMatchObject({ code: 'sem_permissao' });
    await receberContaReceber(db, gerente, r!.id, { chave: chave(), valor: 5000, meio: 'pix' });
    await expect(receberContaReceber(db, gerente, r!.id, { chave: chave(), valor: 1001, meio: 'pix' })).rejects.toMatchObject({ code: 'maior_que_restante' });
    const [depois] = await listarContasReceber(db, gerente, agora);
    expect(depois).toMatchObject({ recebido: 9000, restante: 1000 });
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(4000);
    expect((await listarContasFinanceiras(db, gerente)).find((c) => c.id === conta)!.saldoCalculado).toBe(5000);
    // O fiado não vira pagamento do pedido.
    expect((await buscarConta(db, { tipo: 'pedido', id: p.id })).totalPago).toBe(0);
  });
});

describe('despesas do mês (seção 5.7)', () => {
  it('soma contas por categoria, pequenas despesas do caixa e remuneração', async () => {
    await abrirCaixa(db, rafael, { periodo: 'dia', fundoContado: 50000 });
    const { registrarMovimento } = await import('../src/caixa/caixa.ts');
    await registrarMovimento(db, rafael, { tipo: 'despesa', valor: 1500, descricao: 'Gelo', categoria: 'Compras do dia a dia' });
    await registrarMovimento(db, rafael, { tipo: 'despesa', valor: 1500, descricao: 'Gelo', categoria: 'Compras do dia a dia' });
    await criarContaPagar(db, gerente, { fornecedor: 'Aluguel do salão', categoria: 'Aluguel e fixas', valor: 450000, vencimento: '2026-12-02' }, agora);
    const r = await resumoDespesas(db, gerente, '2026-12');
    expect(r).toMatchObject({ total: 453000, fixas: 450000, variaveis: 3000, naoPagas: 450000, caixa: { saidas: 2, total: 3000, maisFrequente: 'Gelo', vezes: 2 } });
  });
});

describe('banco da conta (selo da tela)', () => {
  it('guarda o banco no cadastro e troca depois; só os proprietários', async () => {
    const { id } = await criarContaFinanceira(db, dono, { nome: 'Nubank', tipo: 'banco', saldoInicial: 0, saldoInicialEm: '2026-12-01', banco: 'nubank' });
    expect((await listarContasFinanceiras(db, dono)).find((c) => c.id === id)?.banco).toBe('nubank');
    await definirBancoDaConta(db, dono, id, { banco: 'itau' });
    expect((await listarContasFinanceiras(db, dono)).find((c) => c.id === id)?.banco).toBe('itau');
    await definirBancoDaConta(db, dono, id, { banco: null });
    expect((await listarContasFinanceiras(db, dono)).find((c) => c.id === id)?.banco).toBeNull();
    await expect(definirBancoDaConta(db, gerente, id, { banco: 'bb' })).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(definirBancoDaConta(db, dono, id, { banco: 'Banco <x>' })).rejects.toThrow();
  });
});
