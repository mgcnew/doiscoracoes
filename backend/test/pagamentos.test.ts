import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { abrirCaixa, situacaoDoCaixa } from '../src/caixa/caixa.ts';
import { criarCategoria, criarProduto } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { alocarProporcional, repartir, taxaDeServico, valorDoDesconto } from '../src/pagamentos/alocacao.ts';
import {
  buscarConta,
  confirmarDevolucao,
  contaDoPedido,
  darDesconto,
  fecharComanda,
  pedirDevolucao,
  receberPagamento,
  removerServico,
  reverterPagamento,
  tirarDesconto,
  type RefConta,
} from '../src/pagamentos/pagamentos.ts';
import { buscarPedido, cancelarPedido, criarPedido, mesas, mudarEtapa, transferirMesa } from '../src/pedidos/pedidos.ts';
import { vendasEntre } from '../src/relatorios/vendas.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let rafael: Ator;
let camila: Ator;
let marcos: Ator;
let prato: string;
let coca: string;
let chaves = 0;
const chave = () => `teste-${++chaves}-${Date.now()}`;

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  const pessoa = async (nome: string, perfil: 'caixa' | 'atendente' | 'entregador') =>
    carregarAtor(db, (await criarPessoa(db, dono, { nome, cargo: nome, perfil })).pessoa.id);
  rafael = await pessoa('Rafael', 'caixa');
  camila = await pessoa('Camila', 'atendente');
  marcos = await pessoa('Marcos', 'entregador');
  const cat = await criarCategoria(db, dono, { nome: 'Pratos' });
  prato = (await criarProduto(db, dono, { categoriaId: cat.id, nome: 'Rodízio', tipo: 'item', precos: [{ tamanhoId: null, centavos: 10000 }] })).id;
  coca = (await criarProduto(db, dono, { categoriaId: cat.id, nome: 'Coca-Cola 2 L', tipo: 'item', precos: [{ tamanhoId: null, centavos: 1400 }] })).id;
});

/** Mesa com R$ 100,00 em produtos: R$ 10,00 de serviço (10% de exemplo). */
async function mesaDeCem(mesa = 7): Promise<RefConta> {
  const p = await criarPedido(db, camila, { canal: 'salao', mesa, itens: [{ quantidade: 1, sabores: [prato] }] });
  return { tipo: 'comanda', id: p.comandaId! };
}

describe('regras puras', () => {
  it('serviço sobre os produtos líquidos, arredondado ao centavo (C-Q12)', () => {
    expect(taxaDeServico(10000, 1000)).toBe(1000);
    expect(taxaDeServico(4545, 1000)).toBe(455);
    expect(taxaDeServico(0, 1000)).toBe(0);
  });

  it('alocação proporcional pelo maior resto (FIN-064, critério 14)', () => {
    expect(alocarProporcional(5000, { produtos: 10000, entrega: 0, servico: 1000 })).toEqual({ produtos: 4545, entrega: 0, servico: 455 });
    for (const v of [1, 7, 333, 7938, 7939]) {
      const r = alocarProporcional(v, { produtos: 6490, entrega: 800, servico: 649 });
      expect(r.produtos + r.entrega + r.servico).toBe(v);
    }
  });
});

describe('receber (FIN-061, FIN-064)', () => {
  it('pagamento parcial sem edição vai proporcional: 45,45 em produtos e 4,55 em serviço', async () => {
    const ref = await mesaDeCem();
    const conta = await receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 5000 });
    expect(conta).toMatchObject({ total: 11000, totalPago: 5000, falta: 6000 });
    expect(conta.pagamentos[0]).toMatchObject({ destino: 'conta', componentes: { produtos: 4545, servico: 455, entrega: 0, gorjeta: 0 } });
  });

  it('distribuição editada que passa do saldo de um componente é recusada', async () => {
    const ref = await mesaDeCem();
    await expect(
      receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 2000, componentes: { produtos: 500, entrega: 0, servico: 1500 } }),
    ).rejects.toMatchObject({ code: 'distribuicao_invalida' });
    const ok = await receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 1000, componentes: { produtos: 0, entrega: 0, servico: 1000 } });
    expect(ok.saldo).toEqual({ produtos: 10000, entrega: 0, servico: 0 });
  });

  it('não recebe mais do que falta; gorjeta vai à parte', async () => {
    const ref = await mesaDeCem();
    await expect(receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 11001 })).rejects.toMatchObject({ code: 'maior_que_falta' });
    const conta = await receberPagamento(db, camila, ref, { chave: chave(), meio: 'credito', valor: 11000, gorjeta: 500 });
    expect(conta).toMatchObject({ total: 11500, totalPago: 11500, falta: 0, devido: { gorjeta: 500 } });
  });

  it('mesmo pagamento reenviado com a mesma chave não duplica (FIN-051, critério 1)', async () => {
    const ref = await mesaDeCem();
    const k = chave();
    await receberPagamento(db, camila, ref, { chave: k, meio: 'debito', valor: 3000 });
    const conta = await receberPagamento(db, camila, ref, { chave: k, meio: 'debito', valor: 3000 });
    expect(conta.pagamentos).toHaveLength(1);
  });

  it('dois pagamentos iguais e legítimos exigem confirmação e ficam distintos (critério 1)', async () => {
    const ref = await mesaDeCem();
    await receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 3000 });
    await expect(receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 3000 })).rejects.toMatchObject({ code: 'pagamento_semelhante' });
    const conta = await receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 3000, confirmarSemelhante: true });
    expect(conta.pagamentos.map((p) => p.id)).toHaveLength(2);
    expect(new Set(conta.pagamentos.map((p) => p.id)).size).toBe(2);
  });

  it('quem não pode receber é recusado e nada é gravado (critério 12)', async () => {
    const ref = await mesaDeCem();
    await expect(receberPagamento(db, marcos, ref, { chave: chave(), meio: 'pix', valor: 1000 })).rejects.toMatchObject({ code: 'sem_permissao' });
    expect((await buscarConta(db, ref)).pagamentos).toHaveLength(0);
  });
});

describe('para onde vai o dinheiro (seção 5.2)', () => {
  it('dinheiro entra no caixa aberto pelo valor pago, com troco; Pix e cartão não', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 });
    const ref = await mesaDeCem();
    const conta = await receberPagamento(db, camila, ref, { chave: chave(), meio: 'dinheiro', valor: 6000, recebido: 10000 });
    expect(conta.pagamentos[0]).toMatchObject({ destino: 'caixa', recebido: 10000, troco: 4000 });
    await receberPagamento(db, camila, ref, { chave: chave(), meio: 'credito', valor: 5000 });
    const { aberto } = await situacaoDoCaixa(db);
    expect(aberto!.esperado).toBe(26000);
    expect(aberto!.movimentos.map((m) => [m.tipo, m.valor])).toEqual([['venda', 6000]]);
  });

  it('dinheiro no caixa sem turno aberto é recusado; entregue menor que o valor também', async () => {
    const ref = await mesaDeCem();
    await expect(receberPagamento(db, camila, ref, { chave: chave(), meio: 'dinheiro', valor: 1000 })).rejects.toMatchObject({ code: 'caixa_fechado' });
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    await expect(receberPagamento(db, camila, ref, { chave: chave(), meio: 'dinheiro', valor: 1000, recebido: 500 })).rejects.toMatchObject({
      code: 'recebido_insuficiente',
    });
  });

  it('meio e destino precisam combinar; dinheiro com o entregador só em pedido despachado', async () => {
    const ref = await mesaDeCem();
    await expect(receberPagamento(db, camila, ref, { chave: chave(), meio: 'credito', valor: 1000, destino: 'caixa' })).rejects.toMatchObject({ code: 'destino_invalido' });
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'Luciana', endereco: 'Rua A, 10', taxaEntregaCentavos: 800, itens: [{ quantidade: 1, sabores: [coca] }] });
    const refP: RefConta = { tipo: 'pedido', id: p.id };
    await expect(receberPagamento(db, camila, refP, { chave: chave(), meio: 'dinheiro', valor: 2200, destino: 'entregador' })).rejects.toMatchObject({ code: 'sem_entregador' });
    await mudarEtapa(db, camila, p.id, 'pronto');
    await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id });
    const conta = await receberPagamento(db, camila, refP, { chave: chave(), meio: 'pix', valor: 2200, destino: 'entregador' });
    // Taxa de entrega é componente próprio; delivery sem serviço (FIN-068).
    expect(conta).toMatchObject({ total: 2200, falta: 0, devido: { produtos: 1400, entrega: 800, servico: 0 } });
    expect(conta.pagamentos[0]).toMatchObject({ destino: 'entregador', componentes: { produtos: 1400, entrega: 800 } });
  });
});

describe('taxa de serviço por canal (FIN-068, critério 29)', () => {
  it('só o salão ligado: a mesa recebe serviço e o delivery não', async () => {
    const mesa = await buscarConta(db, await mesaDeCem());
    expect(mesa.devido.servico).toBe(1000);
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'Luciana', endereco: 'Rua A, 10', taxaEntregaCentavos: 800, itens: [{ quantidade: 1, sabores: [prato] }] });
    expect((await contaDoPedido(db, p.numero)).devido.servico).toBe(0);
    expect(p.servico).toBe(0);
  });
});

describe('reversão (FIN-050, critério 6)', () => {
  it('desfazer gera a reversão; refazer certo dá o mesmo saldo de quem lançou certo', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    const ref = await mesaDeCem();
    const errado = await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'dinheiro', valor: 5000 });
    const depois = await reverterPagamento(db, rafael, errado.pagamentos[0]!.id, 'era Pix');
    expect(depois.pagamentos).toHaveLength(2);
    expect(depois.pagamentos[0]!.revertido).toBe(true);
    expect(depois.falta).toBe(11000);
    const certo = await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'pix', valor: 5000 });
    expect(certo.saldo).toEqual({ produtos: 10000 - 4545, entrega: 0, servico: 1000 - 455 });
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(0);
    await expect(reverterPagamento(db, rafael, errado.pagamentos[0]!.id, 'de novo')).rejects.toMatchObject({ code: 'ja_revertido' });
  });

  it('desfazer pagamento de outra pessoa exige permissão de cancelar', async () => {
    const ref = await mesaDeCem();
    const conta = await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'pix', valor: 1000 });
    await expect(reverterPagamento(db, camila, conta.pagamentos[0]!.id, 'engano')).rejects.toMatchObject({ code: 'sem_permissao' });
  });
});

describe('fechar a conta da mesa (FIN-002)', () => {
  it('só fecha quitada e sem pedido na cozinha; a mesa fica livre', async () => {
    const ref = await mesaDeCem();
    const conta = await buscarConta(db, ref);
    await receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 5500 });
    await expect(fecharComanda(db, camila, ref.id)).rejects.toMatchObject({ code: 'conta_em_aberto' });
    await receberPagamento(db, camila, ref, { chave: chave(), meio: 'credito', valor: 5500 });
    await expect(fecharComanda(db, camila, ref.id)).rejects.toMatchObject({ code: 'pedido_na_cozinha' });
    await mudarEtapa(db, camila, conta.pedidos[0]!.id, 'pronto');
    const fechada = await fecharComanda(db, camila, ref.id);
    expect(fechada.fechadaEm).not.toBeNull();
    expect(fechada.pedidos[0]!.etapa).toBe('concluido');
    expect((await mesas(db)).find((m) => m.mesa === 7)!.comandaId).toBeNull();
    await expect(receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 100 })).rejects.toMatchObject({ code: 'conta_fechada' });
  });

  it('mudar de mesa leva os pagamentos junto (D-10)', async () => {
    const ref = await mesaDeCem(3);
    await receberPagamento(db, camila, ref, { chave: chave(), meio: 'pix', valor: 4000 });
    await transferirMesa(db, dono, 3, 5, 'cliente pediu');
    const nova = (await mesas(db)).find((m) => m.mesa === 5)!;
    expect((await buscarConta(db, { tipo: 'comanda', id: nova.comandaId! })).totalPago).toBe(4000);
  });
});

describe('remover a taxa de serviço (FIN-003, FIN-063)', () => {
  it('antes de pagar: o total cai e fica registrado quem tirou', async () => {
    const ref = await mesaDeCem();
    const conta = await removerServico(db, camila, ref, 'cliente pediu');
    expect(conta).toMatchObject({ total: 10000, servico: { removido: { motivo: 'cliente pediu', por: 'Camila' } } });
    await expect(removerServico(db, camila, ref, 'de novo')).rejects.toMatchObject({ code: 'ja_removido' });
  });

  it('com pago acima do novo total, o excedente fica a devolver, sem reembolso até confirmar (critério 18)', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    const ref = await mesaDeCem();
    await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'dinheiro', valor: 11000 });
    const conta = await removerServico(db, rafael, ref, 'cliente reclamou do atendimento');
    expect(conta).toMatchObject({ total: 10000, falta: 0, aDevolver: 1000, devolvido: 0 });
    // O pagamento original fica como estava.
    expect(conta.pagamentos[0]!.componentes.servico).toBe(1000);
    await expect(fecharComanda(db, rafael, ref.id)).rejects.toMatchObject({ code: 'devolucao_pendente' });
  });

  it('pago em parte: o serviço já pago passa a cobrir os produtos, sem mudar o pagamento original', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    const ref = await mesaDeCem();
    // R$ 55 de R$ 110: R$ 50 de produtos e R$ 5 de serviço (FIN-064).
    await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'pix', valor: 5500 });
    const conta = await removerServico(db, rafael, ref, 'cliente pediu');
    expect(conta).toMatchObject({ total: 10000, falta: 4500, aDevolver: 0, ajusteServico: 500, pago: { produtos: 5500, servico: 0 }, saldo: { produtos: 4500, servico: 0 } });
    expect(conta.pagamentos[0]!.componentes).toMatchObject({ produtos: 5000, servico: 500 });
    // O resto vai todo para os produtos e a conta fecha sem nada a devolver.
    const quitada = await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'pix', valor: 4500 });
    expect(quitada).toMatchObject({ falta: 0, aDevolver: 0, pago: { produtos: 10000, servico: 0 } });
  });

  it('pago a mais: cobre os produtos e só o que sobra fica como serviço a devolver', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    const ref = await mesaDeCem();
    await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'dinheiro', valor: 11000 });
    const conta = await removerServico(db, rafael, ref, 'cliente reclamou');
    expect(conta).toMatchObject({ ajusteServico: 0, aDevolver: 1000, pago: { produtos: 10000, servico: 1000 }, saldo: { servico: -1000 } });
  });
});

describe('retirada só com a conta quitada (PED-003)', () => {
  it('balcão e retirada com valor em aberto não saem como retirados; pago, sai; a mesa não muda', async () => {
    const p = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Sônia', itens: [{ quantidade: 2, sabores: [coca] }] });
    const ref: RefConta = { tipo: 'pedido', id: p.id };
    await mudarEtapa(db, camila, p.id, 'pronto');
    await expect(mudarEtapa(db, camila, p.id, 'concluido')).rejects.toMatchObject({ code: 'conta_em_aberto', message: expect.stringContaining('28,00 a receber') });
    await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'pix', valor: 1000 });
    await expect(mudarEtapa(db, camila, p.id, 'concluido')).rejects.toMatchObject({ code: 'conta_em_aberto', message: expect.stringContaining('18,00 a receber') });
    await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'pix', valor: 1800 });
    expect((await mudarEtapa(db, camila, p.id, 'concluido')).etapa).toBe('concluido');

    const r = await criarPedido(db, camila, { canal: 'retirada', clienteNome: 'Luiz', itens: [{ quantidade: 1, sabores: [coca] }] });
    await mudarEtapa(db, camila, r.id, 'pronto');
    await expect(mudarEtapa(db, camila, r.id, 'concluido')).rejects.toMatchObject({ code: 'conta_em_aberto' });

    // Na mesa, o pedido servido não depende do pagamento: a conta é da comanda e fecha quitada (FIN-002).
    const m = await mesaDeCem();
    const mesa = await buscarConta(db, m);
    await mudarEtapa(db, camila, mesa.pedidos[0]!.id, 'pronto');
    expect((await mudarEtapa(db, camila, mesa.pedidos[0]!.id, 'concluido')).etapa).toBe('concluido');
  });
});

describe('desconto na conta (PRC-005)', () => {
  it('regras puras: R$ até os produtos, % arredondado, divisão proporcional fechando o valor', () => {
    expect(valorDoDesconto(10000, { tipo: 'valor', valor: 15000 })).toBe(10000);
    expect(valorDoDesconto(4990, { tipo: 'percentual', valor: 1000 })).toBe(499);
    expect(repartir(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(repartir(500, [0, 0])).toEqual([0, 0]);
  });

  it('sai dos produtos e a taxa de serviço é recalculada; só quem pode dar desconto, com motivo', async () => {
    const ref = await mesaDeCem();
    await expect(darDesconto(db, rafael, ref, { tipo: 'valor', valor: 1000, motivo: 'cliente antigo' })).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(darDesconto(db, dono, ref, { tipo: 'valor', valor: 1000, motivo: ' ' })).rejects.toThrow();
    await expect(darDesconto(db, dono, ref, { tipo: 'valor', valor: 10001, motivo: 'x' })).rejects.toMatchObject({ code: 'desconto_invalido' });
    await expect(darDesconto(db, dono, ref, { tipo: 'percentual', valor: 10001, motivo: 'x' })).rejects.toMatchObject({ code: 'desconto_invalido' });
    const conta = await darDesconto(db, dono, ref, { tipo: 'valor', valor: 1000, motivo: 'cliente antigo' });
    expect(conta).toMatchObject({ produtosBrutos: 10000, devido: { produtos: 9000, servico: 900 }, total: 9900, desconto: { tipo: 'valor', centavos: 1000, motivo: 'cliente antigo', por: 'Valdeci' } });
    // Dar de novo troca; em %, acompanha o que for lançado depois.
    await darDesconto(db, dono, ref, { tipo: 'percentual', valor: 1000, motivo: 'aniversário' });
    await criarPedido(db, camila, { canal: 'salao', mesa: 7, itens: [{ quantidade: 1, sabores: [prato] }] });
    expect(await buscarConta(db, ref)).toMatchObject({ produtosBrutos: 20000, devido: { produtos: 18000, servico: 1800 }, total: 19800, desconto: { centavos: 2000 } });
    const sem = await tirarDesconto(db, dono, ref);
    expect(sem).toMatchObject({ desconto: null, total: 22000 });
    await expect(tirarDesconto(db, dono, ref)).rejects.toMatchObject({ code: 'sem_desconto' });
  });

  it('com a conta já paga, o que passa do novo total fica a devolver; conta fechada não muda', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    const ref = await mesaDeCem();
    const paga = await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'dinheiro', valor: 11000 });
    const conta = await darDesconto(db, dono, ref, { tipo: 'percentual', valor: 1000, motivo: 'demora na cozinha' });
    expect(conta).toMatchObject({ total: 9900, falta: 0, aDevolver: 1100 });
    await tirarDesconto(db, dono, ref);
    await mudarEtapa(db, rafael, paga.pedidos[0]!.id, 'pronto');
    await fecharComanda(db, rafael, ref.id);
    await expect(darDesconto(db, dono, ref, { tipo: 'valor', valor: 100, motivo: 'x' })).rejects.toMatchObject({ code: 'conta_fechada' });
  });

  it('pedido avulso: o total do pedido já vem com o desconto (o entregador cobra o valor certo)', async () => {
    const p = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Sônia', itens: [{ quantidade: 2, sabores: [coca] }] });
    const ref: RefConta = { tipo: 'pedido', id: p.id };
    expect(await darDesconto(db, dono, ref, { tipo: 'valor', valor: 500, motivo: 'garrafa amassada' })).toMatchObject({ total: 2300 });
    const depois = await buscarPedido(db, p.id);
    expect(depois).toMatchObject({ subtotal: 2800, descontoConta: 500, total: 2300 });
    expect(depois.eventos.at(-1)?.evento).toBe('Desconto na conta: R$ 5,00 (garrafa amassada)');
  });

  it('nos relatórios, o desconto é repartido entre os pedidos e itens da mesa', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 });
    const inicio = new Date(Date.now() - 60_000);
    const ref = await mesaDeCem(4);
    await criarPedido(db, camila, { canal: 'salao', mesa: 4, itens: [{ quantidade: 1, sabores: [coca] }] });
    const conta = await darDesconto(db, dono, ref, { tipo: 'valor', valor: 1140, motivo: 'cliente antigo' });
    await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'pix', valor: conta.falta });
    for (const p of conta.pedidos) await mudarEtapa(db, rafael, p.id, 'pronto');
    await fecharComanda(db, rafael, ref.id);
    const { vendas } = await vendasEntre(db, inicio, new Date(Date.now() + 60_000));
    // R$ 100 + R$ 14 com R$ 11,40 de desconto: R$ 10 e R$ 1,40 (10% de cada).
    expect(vendas.map((v) => v.valor).sort((a, b) => a - b)).toEqual([1260, 9000]);
    expect(vendas.flatMap((v) => v.itens.map((i) => i.total)).sort((a, b) => a - b)).toEqual([1260, 9000]);
  });
});

describe('devolução (FIN-016, critério 7)', () => {
  it('fica pendente até a saída real; uma segunda devolução do mesmo valor é recusada', async () => {
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 20000 });
    const p = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Sônia', itens: [{ quantidade: 2, sabores: [coca] }] });
    const ref: RefConta = { tipo: 'pedido', id: p.id };
    await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'dinheiro', valor: 2800 });
    await cancelarPedido(db, rafael, p.id, 'cliente desistiu');
    let conta = await buscarConta(db, ref);
    expect(conta).toMatchObject({ total: 0, aDevolver: 2800 });

    await expect(pedirDevolucao(db, camila, ref, { valor: 2800, meio: 'dinheiro', motivo: 'cancelado' })).rejects.toMatchObject({ code: 'sem_permissao' });
    conta = await pedirDevolucao(db, rafael, ref, { valor: 2800, meio: 'dinheiro', motivo: 'cliente desistiu' });
    expect(conta).toMatchObject({ aDevolver: 0, devolvido: 0 });
    expect(conta.devolucoes[0]).toMatchObject({ confirmadoEm: null });
    // Ainda não saiu da gaveta.
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(22800);
    await expect(pedirDevolucao(db, rafael, ref, { valor: 2800, meio: 'dinheiro', motivo: 'de novo' })).rejects.toMatchObject({ code: 'devolucao_maior' });

    conta = await confirmarDevolucao(db, rafael, conta.devolucoes[0]!.id);
    expect(conta).toMatchObject({ devolvido: 2800, aDevolver: 0, falta: 0 });
    expect((await situacaoDoCaixa(db)).aberto!.esperado).toBe(20000);
    await expect(confirmarDevolucao(db, rafael, conta.devolucoes[0]!.id)).rejects.toMatchObject({ code: 'ja_confirmada' });
  });
});

describe('lançamento posterior (FIN-067, critério 28)', () => {
  it('pagamento lançado às 20h45 com horário real 20h10 fica com 20h10; antes da abertura ou futuro é recusado', async () => {
    const abertura = new Date('2026-12-02T21:00:00Z'); // 18h em São Paulo
    await abrirCaixa(db, rafael, { periodo: 'noite', fundoContado: 0 }, abertura);
    const ref = await mesaDeCem();
    const agora = new Date('2026-12-02T23:45:00Z');
    const real = new Date('2026-12-02T23:10:00Z');
    const conta = await receberPagamento(db, rafael, ref, { chave: chave(), meio: 'dinheiro', valor: 1000, ocorridoEm: real }, agora);
    expect(conta.pagamentos[0]).toMatchObject({ ocorridoEm: real, lancadoDepois: true });
    const movimento = (await situacaoDoCaixa(db)).aberto!.movimentos[0]!;
    expect(movimento).toMatchObject({ ocorridoEm: real, lancadoDepois: true });
    for (const ocorridoEm of [new Date('2026-12-02T20:59:00Z'), new Date('2026-12-02T23:50:00Z')]) {
      await expect(receberPagamento(db, rafael, ref, { chave: chave(), meio: 'pix', valor: 100, ocorridoEm }, agora)).rejects.toMatchObject({ code: 'horario_invalido' });
    }
  });
});

describe('API', () => {
  it('recebe pela rota com a sessão e devolve a conta', async () => {
    const { buildApp } = await import('../src/app.ts');
    const { hashPin } = await import('../src/acesso/pin.ts');
    const { entrar } = await import('../src/acesso/sessao.ts');
    const { acessoTeste } = await import('./db.ts');
    await db.updateTable('pessoa').set({ pin_hash: await hashPin('2580'), pin_provisorio: false }).where('id', '=', camila.id).execute();
    const { token } = await entrar(db, acessoTeste, camila.id, '2580');
    const app = buildApp({ db, acesso: acessoTeste });
    const p = await criarPedido(db, camila, { canal: 'salao', mesa: 4, itens: [{ quantidade: 1, sabores: [prato] }] });
    const headers = { authorization: `Bearer ${token}` };
    const conta = await app.inject({ method: 'GET', url: `/contas/por-pedido/${p.numero}`, headers });
    expect(conta.json()).toMatchObject({ ref: { tipo: 'comanda' }, total: 11000 });
    const pago = await app.inject({ method: 'POST', url: `/contas/comanda/${p.comandaId}/pagamentos`, headers, payload: { chave: chave(), meio: 'pix', valor: 11000 } });
    expect(pago.statusCode).toBe(201);
    expect(pago.json()).toMatchObject({ falta: 0 });
    await app.close();
  });
});
