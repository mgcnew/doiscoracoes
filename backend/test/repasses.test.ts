import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { abrirCaixa, situacaoDoCaixa } from '../src/caixa/caixa.ts';
import { criarCategoria, criarProduto } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { concluirEntrega, receberRepasse } from '../src/entregas/entregas.ts';
import { criarContaFinanceira, listarContasFinanceiras, resumoDespesas, retiradaPessoal } from '../src/financeiro/financeiro.ts';
import { conciliar, definirTaxas, listarRecebiveis } from '../src/financeiro/maquininha.ts';
import { acertarAdiantamento, adiantar, disponivelParaRepasse, repassarAoFuncionario, situacaoDosRepasses } from '../src/financeiro/repasses.ts';
import { buscarConta, receberPagamento, removerServico, reverterPagamento } from '../src/pagamentos/pagamentos.ts';
import { criarPedido, mudarEtapa } from '../src/pedidos/pedidos.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let rafael: Ator;
let camila: Ator;
let marcos: Ator;
let prato: string;
let n = 0;
const chave = () => `rep-${++n}-${Date.now()}`;

beforeEach(async () => {
  await limparBanco(db);
  // Parâmetros não são apagados pela limpeza: volta aos de exemplo.
  await db.updateTable('parametro').set({ valor: JSON.stringify({}) }).where('chave', '=', 'maquininha_taxas').execute();
  await db.updateTable('parametro').set({ valor: JSON.stringify(['salao']) }).where('chave', '=', 'servico_canais').execute();
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  rafael = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Rafael', cargo: 'Caixa', perfil: 'caixa' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Garçonete', perfil: 'atendente' })).pessoa.id);
  marcos = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Marcos', cargo: 'Entregador', perfil: 'entregador' })).pessoa.id);
  const cat = await criarCategoria(db, dono, { nome: 'Pratos' });
  prato = (await criarProduto(db, dono, { categoriaId: cat.id, nome: 'Rodízio', tipo: 'item', precos: [{ tamanhoId: null, centavos: 10000 }] })).id;
});

const contas = async () => {
  const maq = (await criarContaFinanceira(db, dono, { nome: 'Conta da maquininha', tipo: 'maquininha', saldoInicial: 0, saldoInicialEm: '2026-12-01', recebeMaquininha: true })).id;
  const banco = (await criarContaFinanceira(db, dono, { nome: 'Conta principal', tipo: 'banco', saldoInicial: 0, saldoInicialEm: '2026-12-01', recebePix: true })).id;
  return { maq, banco };
};
const mesa = async (m = 7) => ({ tipo: 'comanda' as const, id: (await criarPedido(db, camila, { canal: 'salao', mesa: m, itens: [{ quantidade: 1, sabores: [prato] }] })).comandaId! });

describe('maquininha (FIN-015, FIN-066)', () => {
  it('cartão credita a conta interna uma vez; a conciliação baixa sem novo crédito (critério 5)', async () => {
    const { maq, banco } = await contas();
    const ref = await mesa();
    await receberPagamento(db, camila, ref, { chave: chave(), meio: 'credito', valor: 11000 });
    let saldo = await listarContasFinanceiras(db, dono);
    expect(saldo.find((c) => c.id === maq)!.saldoCalculado).toBe(11000);
    const { recebiveis } = await listarRecebiveis(db, dono);
    expect(recebiveis).toMatchObject([{ meio: 'credito', valor: 11000, esperado: 11000, previstoPara: null, atrasado: false }]);
    await conciliar(db, dono, { chave: chave(), itens: [recebiveis[0]!.id], creditado: 11000, creditadoEm: '2026-12-03', contaDestinoId: banco });
    saldo = await listarContasFinanceiras(db, dono);
    expect(saldo.find((c) => c.id === maq)!.saldoCalculado).toBe(0);
    expect(saldo.find((c) => c.id === banco)!.saldoCalculado).toBe(11000);
    expect((await listarRecebiveis(db, dono)).recebiveis).toHaveLength(0);
    // Conciliar de novo o mesmo recebível é recusado.
    await expect(conciliar(db, dono, { chave: chave(), itens: [recebiveis[0]!.id], creditado: 11000, creditadoEm: '2026-12-03', contaDestinoId: banco })).rejects.toMatchObject({ code: 'recebivel_invalido' });
  });

  it('vale de R$ 100 sem taxa espera R$ 100; repasse de R$ 94 registra R$ 6 de taxa e não muda a venda (critério 21)', async () => {
    const { banco } = await contas();
    const p = await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [prato] }] });
    const ref = { tipo: 'pedido' as const, id: p.id };
    await receberPagamento(db, camila, ref, { chave: chave(), meio: 'vale', bandeira: 'Alelo', valor: 10000 });
    const [r] = (await listarRecebiveis(db, dono)).recebiveis;
    expect(r).toMatchObject({ valor: 10000, esperado: 10000, bandeira: 'Alelo' });
    await conciliar(db, dono, { chave: chave(), itens: [r!.id], creditado: 9400, creditadoEm: '2026-12-10', contaDestinoId: banco });
    const { conciliacoes } = await listarRecebiveis(db, dono);
    expect(conciliacoes[0]).toMatchObject({ creditado: 9400, taxa: 600 });
    const conta = await buscarConta(db, ref);
    expect(conta).toMatchObject({ total: 10000, totalPago: 10000 });
    expect((await resumoDespesas(db, dono, '2026-12')).categorias).toContainEqual({ nome: 'Taxa da operadora', tipo: 'variavel', valor: 600 });
    await expect(reverterPagamento(db, dono, conta.pagamentos[0]!.id, 'engano')).rejects.toMatchObject({ code: 'nao_reversivel' });
  });

  it('com taxa e prazo configurados, mostra o esperado e a data prevista; só os proprietários configuram', async () => {
    await contas();
    await expect(definirTaxas(db, rafael, { credito: { taxa: 300 } })).rejects.toMatchObject({ code: 'sem_permissao' });
    await definirTaxas(db, dono, { credito: { taxa: 300, prazoDias: 30 } });
    const ref = await mesa();
    await receberPagamento(db, camila, ref, { chave: chave(), meio: 'credito', valor: 11000 }, new Date('2026-12-02T23:00:00Z'));
    const [r] = (await listarRecebiveis(db, dono)).recebiveis;
    expect(r).toMatchObject({ esperado: 11000 - 330, previstoPara: '2027-01-01' });
  });

  it('vale: bandeira obrigatória no caixa, da lista; taxa da bandeira e, sem ela, a geral do vale (PAG-002)', async () => {
    await contas();
    const conta = async () => ({ tipo: 'pedido' as const, id: (await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [prato] }] })).id });
    await expect(receberPagamento(db, camila, await conta(), { chave: chave(), meio: 'vale', valor: 10000 })).rejects.toMatchObject({ code: 'bandeira_obrigatoria' });
    await expect(receberPagamento(db, camila, await conta(), { chave: chave(), meio: 'vale', bandeira: 'Banricard', valor: 10000 })).rejects.toMatchObject({ code: 'bandeira_invalida' });
    await definirTaxas(db, dono, { vale: { taxa: 500 }, 'vale:Alelo': { taxa: 700 } });
    await receberPagamento(db, camila, await conta(), { chave: chave(), meio: 'vale', bandeira: 'alelo', valor: 10000 });
    await receberPagamento(db, camila, await conta(), { chave: chave(), meio: 'vale', bandeira: 'VR', valor: 10000 });
    const rs = (await listarRecebiveis(db, dono)).recebiveis;
    expect(rs.map((r) => [r.bandeira, r.esperado])).toEqual([
      ['Alelo', 9300],
      ['VR', 9500],
    ]);
  });

  it('Pix que o entregador repassou pela maquininha também é recebível', async () => {
    await contas();
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'L', endereco: 'R', taxaEntregaCentavos: 0, itens: [{ quantidade: 1, sabores: [prato] }] });
    await mudarEtapa(db, camila, p.id, 'pronto');
    await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id });
    await concluirEntrega(db, rafael, p.id, { pagamento: { chave: chave(), meio: 'pix', destinoPix: 'entregador' } });
    await receberRepasse(db, rafael, marcos.id, { chave: chave(), valor: 10000, meio: 'maquininha' });
    expect((await listarRecebiveis(db, dono)).recebiveis).toMatchObject([{ meio: 'pix', origem: 'Repasse de Marcos', valor: 10000 }]);
  });
});

describe('repasse de serviço e gorjeta (FIN-059, FIN-060)', () => {
  it('R$ 4,55 recebidos: R$ 4,56 é recusado, R$ 4,55 aceito; duas tentativas simultâneas dão um repasse só (critério 15)', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 10000 });
    const ref = await mesa();
    // R$ 50 de R$ 110: R$ 45,45 em produtos e R$ 4,55 em serviço, em dinheiro no caixa.
    await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'dinheiro', valor: 5000 });
    expect((await disponivelParaRepasse(db)).servico.disponivel).toBe(455);
    const base = { categoria: 'servico' as const, pessoaId: camila.id, origem: 'caixa' as const };
    await expect(repassarAoFuncionario(db, dono, { ...base, chave: chave(), valor: 456 })).rejects.toMatchObject({ code: 'acima_do_disponivel' });
    const tentativas = await Promise.allSettled([repassarAoFuncionario(db, dono, { ...base, chave: chave(), valor: 455 }), repassarAoFuncionario(db, dono, { ...base, chave: chave(), valor: 455 })]);
    expect(tentativas.filter((t) => t.status === 'fulfilled')).toHaveLength(1);
    expect((await situacaoDosRepasses(db, dono)).historico).toHaveLength(1);
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(10000 + 5000 - 455);
  });

  it('serviço em Pix com o entregador só fica disponível depois do repasse dele (critério 16)', async () => {
    const { pendenciasDoEntregador } = await import('../src/entregas/pendencias.ts');
    await definirServicoNoDelivery();
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'L', endereco: 'R', taxaEntregaCentavos: 0, itens: [{ quantidade: 1, sabores: [prato] }] });
    await mudarEtapa(db, camila, p.id, 'pronto');
    await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id });
    await concluirEntrega(db, rafael, p.id, { pagamento: { chave: chave(), meio: 'pix', destinoPix: 'entregador' } });
    expect((await disponivelParaRepasse(db)).servico.disponivel).toBe(0);
    await receberRepasse(db, rafael, marcos.id, { chave: chave(), valor: 5000, meio: 'conta' });
    expect((await disponivelParaRepasse(db)).servico.disponivel).toBe(0);
    await receberRepasse(db, rafael, marcos.id, { chave: chave(), valor: 6000, meio: 'conta' });
    expect(await pendenciasDoEntregador(db, marcos.id)).toHaveLength(0);
    expect((await disponivelParaRepasse(db)).servico.disponivel).toBe(1000);
  });

  it('tirar a taxa depois de repassada deixa o saldo negativo e bloqueia novo repasse (critério 17)', async () => {
    const { banco } = await contas();
    const ref = await mesa();
    await receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 11000 });
    await repassarAoFuncionario(db, dono, { chave: chave(), categoria: 'servico', pessoaId: camila.id, valor: 1000, origem: 'conta', contaId: banco });
    await removerServico(db, camila, ref, 'cliente reclamou');
    const s = await situacaoDosRepasses(db, dono);
    expect(s.servico).toMatchObject({ disponivel: -1000, repassado: 1000 });
    expect(s.historico).toHaveLength(1);
    // Outra mesa paga serviço, mas o saldo continua negativo: repasse recusado.
    await receberPagamento(db, camila, await mesa(8), { chave: chave(), meio: 'pix', valor: 11000 });
    expect((await disponivelParaRepasse(db)).servico.disponivel).toBe(0);
    await expect(repassarAoFuncionario(db, dono, { chave: chave(), categoria: 'servico', pessoaId: camila.id, valor: 1, origem: 'conta', contaId: banco })).rejects.toMatchObject({ code: 'acima_do_disponivel' });
  });

  it('gorjeta é categoria separada; só proprietário repassa', async () => {
    const { banco } = await contas();
    await receberPagamento(db, camila, await mesa(), { chave: chave(), meio: 'pix', valor: 11000, gorjeta: 500 });
    expect((await disponivelParaRepasse(db)).gorjeta.disponivel).toBe(500);
    await expect(repassarAoFuncionario(db, rafael, { chave: chave(), categoria: 'gorjeta', pessoaId: camila.id, valor: 500, origem: 'conta', contaId: banco })).rejects.toMatchObject({ code: 'sem_permissao' });
    await repassarAoFuncionario(db, dono, { chave: chave(), categoria: 'gorjeta', pessoaId: camila.id, valor: 500, origem: 'conta', contaId: banco });
    expect((await listarContasFinanceiras(db, dono)).find((c) => c.id === banco)!.saldoCalculado).toBe(11500 - 500);
  });
});

describe('adiantamento e retirada pelo caixa (FIN-011, FIN-012)', () => {
  it('adiantamento sai do caixa; acerto até o saldo; retirada pessoal no caixa', async () => {
    await abrirCaixa(db, rafael, { periodo: 'dia', fundoContado: 30000 });
    await adiantar(db, dono, { chave: chave(), pessoaId: camila.id, valor: 10000, motivo: 'farmácia', origem: 'caixa' });
    await expect(acertarAdiantamento(db, dono, { chave: chave(), pessoaId: camila.id, valor: 10001, motivo: 'desconto' })).rejects.toMatchObject({ code: 'maior_que_saldo' });
    await acertarAdiantamento(db, dono, { chave: chave(), pessoaId: camila.id, valor: 4000, motivo: 'descontado no pagamento de dezembro' });
    expect((await situacaoDosRepasses(db, dono)).adiantamentos).toEqual([{ pessoaId: camila.id, nome: 'Camila', saldo: 6000 }]);
    await retiradaPessoal(db, dono, { origem: 'caixa', pessoaId: dono.id, valor: 5000, motivo: 'pró-labore' });
    const t = (await situacaoDoCaixa(db)).aberto!;
    expect(t.esperado).toBe(30000 - 10000 - 5000);
    expect(t.movimentos.map((m) => m.tipo)).toEqual(['adiantamento', 'retirada_pessoal']);
  });
});

async function definirServicoNoDelivery() {
  await db.updateTable('parametro').set({ valor: JSON.stringify(['salao', 'delivery']) }).where('chave', '=', 'servico_canais').execute();
}

