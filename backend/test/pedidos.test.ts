import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { criarCategoria, criarComplemento, criarProduto, criarPromocao, criarTamanho, definirDisponivel } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import {
  acrescentarItens,
  alterarClienteDoPedido,
  alterarObservacao,
  cancelarItem,
  cancelarPedido,
  criarPedido,
  historicoDoDia,
  mesas,
  mudarEtapa,
  pedidosEmAndamento,
  recusarPedido,
  transferirItem,
  transferirMesa,
  trocarCanal,
} from '../src/pedidos/pedidos.ts';
import { buildApp } from '../src/app.ts';
import { hashPin } from '../src/acesso/pin.ts';
import { entrar } from '../src/acesso/sessao.ts';
import { acessoTeste, limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

// Sexta, 27/11/2026, 20h30 em São Paulo.
const noite = new Date('2026-11-27T23:30:00Z');

let dono: Ator;
let camila: Ator;
let cozinha: Ator;
let marcos: Ator;
let c: { g: string; calabresa: string; mussarela: string; coca: string; borda: string };

const comPessoa = async (nome: string, perfil: 'atendente' | 'entregador', permissoes?: Array<'coz_preparo'>) =>
  carregarAtor(db, (await criarPessoa(db, dono, { nome, cargo: nome, perfil, ...(permissoes && { permissoes }) })).pessoa.id);

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  camila = await comPessoa('Camila', 'atendente');
  cozinha = await comPessoa('Aparecida', 'atendente', ['coz_preparo']);
  marcos = await comPessoa('Marcos', 'entregador');
  const pizzas = await criarCategoria(db, dono, { nome: 'Pizzas' });
  const bebidas = await criarCategoria(db, dono, { nome: 'Bebidas' });
  const g = await criarTamanho(db, dono, { nome: 'Grande' });
  const calabresa = await criarProduto(db, dono, { categoriaId: pizzas.id, nome: 'Calabresa', tipo: 'pizza', precos: [{ tamanhoId: g.id, centavos: 6490 }] });
  const mussarela = await criarProduto(db, dono, { categoriaId: pizzas.id, nome: 'Mussarela', tipo: 'pizza', precos: [{ tamanhoId: g.id, centavos: 5990 }] });
  const coca = await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Coca-Cola 2 L', tipo: 'item', vaiCozinha: true, precos: [{ tamanhoId: null, centavos: 1400 }] });
  const borda = await criarComplemento(db, dono, { tipo: 'borda', nome: 'Catupiry', categorias: [pizzas.id], precos: [{ tamanhoId: null, centavos: 1000 }] });
  c = { g: g.id, calabresa: calabresa.id, mussarela: mussarela.id, coca: coca.id, borda: borda.id };
});

const coca = (quantidade = 1) => ({ quantidade, sabores: [c.coca] });

describe('criar pedido', () => {
  it('número sequencial, contínuo e gerado no servidor (D-12)', async () => {
    const a = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Sônia', itens: [coca()] }, noite);
    const b = await criarPedido(db, camila, { canal: 'retirada', itens: [coca()] }, noite);
    expect([a.numero, b.numero]).toEqual([1001, 1002]);
    expect(a).toMatchObject({ etapa: 'preparo', criadoPor: 'Camila', total: 1400 });
  });

  it('envio inválido não consome número (C-Q10, critério 25)', async () => {
    await definirDisponivel(db, dono, c.calabresa, false);
    await expect(criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [c.calabresa], tamanhoId: c.g }] }, noite)).rejects.toMatchObject({
      code: 'indisponivel',
    });
    await expect(criarPedido(db, camila, { canal: 'salao', itens: [coca()] }, noite)).rejects.toThrow(/mesa/);
    expect((await criarPedido(db, camila, { canal: 'balcao', itens: [coca()] }, noite)).numero).toBe(1001);
  });

  it('pedidos ao mesmo tempo recebem números distintos e sem buraco', async () => {
    const r = await Promise.all(Array.from({ length: 6 }, () => criarPedido(db, camila, { canal: 'balcao', itens: [coca()] }, noite)));
    expect(r.map((p) => p.numero).sort()).toEqual([1001, 1002, 1003, 1004, 1005, 1006]);
  });

  it('o preço vem do catálogo: meio a meio, borda e promoção da noite (C-Q13)', async () => {
    await criarPromocao(db, dono, { nome: 'Calabresa 49,90', tipo: 'preco_fixo', valor: 4990, inicio: '2026-11-01', canais: ['salao'], alvos: [{ produtoId: c.calabresa }] });
    const p = await criarPedido(db, camila, { canal: 'salao', mesa: 7, itens: [{ quantidade: 2, sabores: [c.calabresa, c.mussarela], tamanhoId: c.g, complementos: [c.borda] }] }, noite);
    // Calabresa 49,90 (promoção) e mussarela 59,90 → 59,90 + borda 10,00 = 69,90 × 2.
    expect(p.itens[0]).toMatchObject({ unitario: 6990, total: 13980, descricao: 'meio Calabresa e meio Mussarela, Grande + Borda de Catupiry' });
  });

  it('desconto manual: precisa de permissão e motivo, e vem depois da promoção (PRC-001)', async () => {
    const item = { quantidade: 1, sabores: [c.calabresa], tamanhoId: c.g, desconto: { tipo: 'percentual' as const, valor: 1000, motivo: 'cliente antigo' } };
    await expect(criarPedido(db, camila, { canal: 'balcao', itens: [item] }, noite)).rejects.toMatchObject({ code: 'sem_permissao' });
    const p = await criarPedido(db, dono, { canal: 'balcao', itens: [item] }, noite);
    expect(p.itens[0]).toMatchObject({ unitario: 6490, desconto: 649, total: 5841, descontoMotivo: 'cliente antigo' });
    await expect(criarPedido(db, dono, { canal: 'balcao', itens: [{ ...item, desconto: { tipo: 'valor', valor: 100, motivo: ' ' } }] }, noite)).rejects.toThrow();
    // Bebida e item de preço único (sem tamanho): o mesmo desconto por unidade.
    const bebida = await criarPedido(db, dono, { canal: 'balcao', itens: [{ ...coca(2), tamanhoId: null, complementos: [], desconto: { tipo: 'valor', valor: 200, motivo: 'troca de garrafa' } }] }, noite);
    expect(bebida.itens[0]).toMatchObject({ unitario: 1400, desconto: 200, total: 2400, descontoMotivo: 'troca de garrafa' });
  });

  it('delivery: nome, endereço e taxa informada pela equipe, marcada como manual (FIN-040)', async () => {
    await expect(criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', itens: [coca()] }, noite)).rejects.toThrow(/endereço/);
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'Luciana', endereco: 'Rua Tiradentes, 1.120', taxaEntregaCentavos: 800, itens: [coca(2)] }, noite);
    expect(p).toMatchObject({ subtotal: 2800, taxaEntrega: 800, total: 3600, taxaEntregaManual: true });
    await expect(criarPedido(db, camila, { canal: 'balcao', taxaEntregaCentavos: 800, itens: [coca()] }, noite)).rejects.toThrow(/taxa/);
  });

  it('o que não vai para a cozinha fica fora da comanda; só isso no pedido, ele entra pronto (PED-005)', async () => {
    const bebidas = await criarCategoria(db, dono, { nome: 'Bebidas geladas' });
    const suco = await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Suco', tipo: 'item', precos: [{ tamanhoId: null, centavos: 900 }] });
    const doSuco = { quantidade: 1, sabores: [suco.id] };
    const misto = await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [c.calabresa], tamanhoId: c.g }, doSuco] }, noite);
    expect(misto.etapa).toBe('preparo');
    expect(misto.itens.map((i) => i.vaiCozinha)).toEqual([true, false]);
    const comanda = await db.selectFrom('impressao').select('conteudo').where('pedido_id', '=', misto.id).executeTakeFirstOrThrow();
    expect(JSON.stringify(comanda.conteudo)).not.toContain('Suco');
    const soSuco = await criarPedido(db, camila, { canal: 'balcao', itens: [doSuco] }, noite);
    expect(soSuco.etapa).toBe('pronto');
    expect(await db.selectFrom('impressao').select('id').where('pedido_id', '=', soSuco.id).execute()).toHaveLength(0);
  });

  it('delivery: a forma de pagamento combinada é obrigatória e fica no pedido (PED-004)', async () => {
    const base = { canal: 'delivery' as const, clienteNome: 'Luciana', endereco: 'Rua A, 10', taxaEntregaCentavos: 800, itens: [coca()] };
    await expect(criarPedido(db, camila, base, noite)).rejects.toThrow(/pagamento combinada/);
    const p = await criarPedido(db, camila, { ...base, pagamentoCombinado: 'Dinheiro na entrega, troco para 100,00' }, noite);
    expect(p.pagamentoIntencao).toBe('Dinheiro na entrega, troco para 100,00');
    // Na retirada é opcional; no balcão não existe.
    await expect(criarPedido(db, camila, { canal: 'retirada', clienteNome: 'Rodrigo', itens: [coca()] }, noite)).resolves.toBeTruthy();
    await expect(criarPedido(db, camila, { canal: 'balcao', pagamentoCombinado: 'Pix', itens: [coca()] }, noite)).rejects.toThrow(/Só delivery e retirada/);
  });
});

describe('comanda da mesa (D-10)', () => {
  it('vários pedidos na mesma comanda aberta; o mapa do salão vem das comandas', async () => {
    const a = await criarPedido(db, camila, { canal: 'salao', mesa: 7, itens: [coca()] }, noite);
    const b = await criarPedido(db, camila, { canal: 'salao', mesa: 7, itens: [coca(2)] }, noite);
    expect(b.comandaId).toBe(a.comandaId);
    const m = await mesas(db);
    expect(m).toHaveLength(12);
    expect(m[6]).toMatchObject({ mesa: 7, total: 4200, pedidos: [a.numero, b.numero] });
    expect(m[0]).toMatchObject({ mesa: 1, comandaId: null });
    await expect(criarPedido(db, camila, { canal: 'salao', mesa: 13, itens: [coca()] }, noite)).rejects.toMatchObject({ code: 'mesa_invalida' });
  });

  it('pedido servido continua na tela enquanto a comanda está aberta', async () => {
    const p = await criarPedido(db, camila, { canal: 'salao', mesa: 2, itens: [coca()] }, noite);
    await mudarEtapa(db, camila, p.id, 'pronto');
    await mudarEtapa(db, camila, p.id, 'concluido');
    expect((await pedidosEmAndamento(db)).map((x) => x.numero)).toContain(p.numero);
  });
});

describe('etapas (D-08)', () => {
  it('cozinha marca pronto e desfaz; não conclui nem despacha (D-05)', async () => {
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'L', endereco: 'Rua A', taxaEntregaCentavos: 800, itens: [coca()] }, noite);
    await mudarEtapa(db, cozinha, p.id, 'pronto');
    await mudarEtapa(db, cozinha, p.id, 'preparo');
    const pronto = await mudarEtapa(db, cozinha, p.id, 'pronto');
    expect(pronto.eventos.map((e) => e.evento)).toEqual(['Recebido e enviado para preparo', 'Pagamento combinado: Pix na entrega', 'Taxa de entrega informada pela equipe: Cálculo pela rota desligado (sem chave do Google)', 'Pronto', 'Voltou para preparo', 'Pronto']);
    await expect(mudarEtapa(db, cozinha, p.id, 'entrega', { entregadorId: marcos.id })).rejects.toMatchObject({ code: 'sem_permissao' });
  });

  it('delivery sai com o entregador escolhido (C-07); ele mesmo conclui a entrega', async () => {
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'L', endereco: 'Rua A', taxaEntregaCentavos: 800, itens: [coca()] }, noite);
    await mudarEtapa(db, camila, p.id, 'pronto');
    await expect(mudarEtapa(db, camila, p.id, 'entrega')).rejects.toMatchObject({ code: 'entregador_obrigatorio' });
    await expect(mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: camila.id })).rejects.toMatchObject({ code: 'entregador_invalido' });
    const saiu = await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id });
    expect(saiu).toMatchObject({ etapa: 'entrega', entregador: { nome: 'Marcos' } });
    expect(saiu.eventos.at(-1)?.evento).toBe('Saiu com Marcos');
    expect((await mudarEtapa(db, marcos, p.id, 'concluido')).etapa).toBe('concluido');
  });

  it('caminhos que não existem são recusados', async () => {
    const p = await criarPedido(db, camila, { canal: 'balcao', itens: [coca()] }, noite);
    await expect(mudarEtapa(db, camila, p.id, 'concluido')).rejects.toMatchObject({ code: 'etapa_invalida' });
    await mudarEtapa(db, camila, p.id, 'pronto');
    await expect(mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id })).rejects.toMatchObject({ code: 'etapa_invalida' });
  });

  it('recusar: só aguardando, com motivo e permissão; o número fica (C-Q10)', async () => {
    const p = await criarPedido(db, camila, { canal: 'balcao', itens: [coca()] }, noite);
    await expect(recusarPedido(db, dono, p.id, 'teste')).rejects.toMatchObject({ code: 'ja_decidido' });
    // Pedido do cardápio (etapa 11) chega aguardando; aqui, simulado direto no banco.
    await db.updateTable('pedido').set({ etapa: 'aguardando', origem: 'cardapio' }).where('id', '=', p.id).execute();
    await expect(recusarPedido(db, camila, p.id, 'fora da área')).rejects.toMatchObject({ code: 'sem_permissao' });
    const r = await recusarPedido(db, dono, p.id, 'Endereço fora da área de entrega');
    expect(r).toMatchObject({ etapa: 'recusado', numero: p.numero, motivoRecusa: 'Endereço fora da área de entrega' });
    expect((await historicoDoDia(db, noite)).map((x) => x.numero)).toContain(p.numero);
  });
});

describe('cancelar, acrescentar e transferir (6b)', () => {
  it('cancelamento parcial: reduz a quantidade, recalcula e guarda o histórico (C-Q03)', async () => {
    const p = await criarPedido(db, camila, { canal: 'balcao', itens: [coca(3)] }, noite);
    const item = p.itens[0]!;
    await expect(cancelarItem(db, camila, p.id, item.id, 1, 'pediu errado')).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(cancelarItem(db, dono, p.id, item.id, 4, 'x')).rejects.toMatchObject({ code: 'quantidade_invalida' });
    const r = await cancelarItem(db, dono, p.id, item.id, 1, 'pediu errado');
    expect(r.itens[0]).toMatchObject({ quantidade: 3, quantidadeCancelada: 1, total: 2800 });
    expect(r.total).toBe(2800);
    expect(r.eventos.at(-1)?.evento).toBe('Cancelado 1x Coca-Cola 2 L: pediu errado');
    // Cancelar o resto cancela o pedido, e o número continua com ele.
    const fim = await cancelarItem(db, dono, p.id, item.id, 2, 'desistiu');
    expect(fim).toMatchObject({ etapa: 'cancelado', numero: p.numero });
  });

  it('cancelar o pedido inteiro exige motivo; pedido cancelado sai do quadro e vai para o histórico', async () => {
    const p = await criarPedido(db, camila, { canal: 'balcao', itens: [coca()] }, noite);
    await expect(cancelarPedido(db, dono, p.id, '  ')).rejects.toThrow();
    await cancelarPedido(db, dono, p.id, 'cliente foi embora');
    expect((await pedidosEmAndamento(db)).map((x) => x.numero)).not.toContain(p.numero);
    expect((await historicoDoDia(db, noite)).find((x) => x.numero === p.numero)).toMatchObject({ etapa: 'cancelado', motivoCancelamento: 'cliente foi embora' });
    await expect(cancelarPedido(db, dono, p.id, 'de novo')).rejects.toMatchObject({ code: 'etapa_invalida' });
  });

  it('acrescentar em pedido despachado fica destacado (FIN-037, FIN-038); na mesa vai para a comanda', async () => {
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'L', endereco: 'Rua A', taxaEntregaCentavos: 0, itens: [coca()] }, noite);
    await mudarEtapa(db, camila, p.id, 'pronto');
    await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id });
    const r = await acrescentarItens(db, camila, p.id, [coca()], noite);
    expect(r).toMatchObject({ total: 2800, etapa: 'entrega' });
    expect(r.alteradoEm).not.toBeNull();
    expect(r.eventos.at(-1)?.evento).toBe('Acrescentado: 1x Coca-Cola 2 L (com o entregador na rua)');
    const mesa = await criarPedido(db, camila, { canal: 'salao', mesa: 4, itens: [coca()] }, noite);
    await expect(acrescentarItens(db, camila, mesa.id, [coca()], noite)).rejects.toMatchObject({ code: 'use_a_comanda' });
  });

  it('transferir a mesa: os pedidos vão para a outra comanda e a antiga fecha (D-10)', async () => {
    const a = await criarPedido(db, camila, { canal: 'salao', mesa: 3, itens: [coca()] }, noite);
    await criarPedido(db, camila, { canal: 'salao', mesa: 5, itens: [coca(2)] }, noite);
    await expect(transferirMesa(db, camila, 3, 5, 'mudaram')).rejects.toMatchObject({ code: 'sem_permissao' });
    const m = await transferirMesa(db, dono, 3, 5, 'juntaram as mesas');
    expect(m[2]).toMatchObject({ mesa: 3, comandaId: null });
    expect(m[4]).toMatchObject({ mesa: 5, total: 4200 });
    expect(m[4]!.pedidos).toContain(a.numero);
  });

  it('transferir um item: sai da mesa como cancelamento e entra na outra pelo mesmo preço', async () => {
    const p = await criarPedido(db, camila, { canal: 'salao', mesa: 1, itens: [coca(2)] }, noite);
    const novo = await transferirItem(db, dono, p.id, p.itens[0]!.id, 1, 2);
    expect(novo).toMatchObject({ mesa: 2, total: 1400 });
    const m = await mesas(db);
    expect([m[0]!.total, m[1]!.total]).toEqual([1400, 1400]);
  });
});

describe('mudanças depois de lançado (PED-002)', () => {
  const comandas = async (pedidoId: string) =>
    (await db.selectFrom('impressao').select(['tipo', 'conteudo']).where('pedido_id', '=', pedidoId).orderBy('criada_em').execute()).map((i) => ({
      tipo: i.tipo,
      aviso: (i.conteudo as { aviso: string | null }).aviso,
    }));

  it('balcão vira delivery com a taxa, e delivery vira retirada sem ela; itens mantêm o preço', async () => {
    const p = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Rodrigo', itens: [coca(2)] }, noite);
    await expect(trocarCanal(db, camila, p.id, { canal: 'delivery', clienteNome: 'Rodrigo' }, noite, null)).rejects.toThrow(/endereço/);
    await expect(trocarCanal(db, camila, p.id, { canal: 'delivery', clienteNome: 'Rodrigo', endereco: 'Rua A, 10' }, noite, null)).rejects.toMatchObject({ code: 'taxa_obrigatoria' });
    const d = await trocarCanal(db, camila, p.id, { canal: 'delivery', clienteNome: 'Rodrigo', clienteTelefone: '43999990000', endereco: 'Rua A, 10', taxaEntregaCentavos: 800 }, noite, null);
    expect(d).toMatchObject({ canal: 'delivery', endereco: 'Rua A, 10', taxaEntrega: 800, subtotal: 2800, total: 3600, clienteTelefone: '43999990000' });
    expect(d.eventos.at(-1)?.evento).toBe('Tipo trocado de balcão para delivery, entrega em Rua A, 10 com taxa de 8,00');
    const r = await trocarCanal(db, camila, p.id, { canal: 'retirada' }, noite, null);
    expect(r).toMatchObject({ canal: 'retirada', endereco: null, taxaEntrega: 0, total: 2800, entregador: null });
    expect(r.eventos.at(-1)?.evento).toBe('Tipo trocado de delivery para retirada, sem a taxa de entrega de 8,00');
    // Lançado pela equipe, o pedido já está na cozinha: cada troca sai impressa.
    expect((await comandas(p.id)).map((x) => x.aviso)).toEqual([null, 'Agora é delivery (era balcão)', 'Agora é retirada (era delivery)']);
  });

  it('na cozinha, a mudança sai impressa e fica destacada; na rua ou na mesa não troca', async () => {
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Pix na entrega', clienteNome: 'L', endereco: 'Rua A', taxaEntregaCentavos: 800, itens: [coca()] }, noite);
    await mudarEtapa(db, camila, p.id, 'pronto');
    await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id });
    await expect(trocarCanal(db, camila, p.id, { canal: 'retirada' }, noite, null)).rejects.toThrow(/voltou sem entregar/);
    await mudarEtapa(db, camila, p.id, 'pronto');
    const r = await trocarCanal(db, camila, p.id, { canal: 'retirada' }, noite, null);
    expect(r.alteradoEm).not.toBeNull();
    expect((await comandas(p.id)).at(-1)).toEqual({ tipo: 'alteracao', aviso: 'Agora é retirada (era delivery)' });
    const mesa = await criarPedido(db, camila, { canal: 'salao', mesa: 3, itens: [coca()] }, noite);
    await expect(trocarCanal(db, camila, mesa.id, { canal: 'balcao' }, noite, null)).rejects.toMatchObject({ code: 'use_a_comanda' });
    await expect(trocarCanal(db, marcos, p.id, { canal: 'balcao' }, noite, null)).rejects.toMatchObject({ code: 'sem_permissao' });
  });

  it('cliente e pagamento combinado mudam com registro na linha do tempo', async () => {
    const p = await criarPedido(db, camila, { canal: 'delivery', pagamentoCombinado: 'Dinheiro na entrega', clienteNome: 'Luciana', endereco: 'Rua A', taxaEntregaCentavos: 800, itens: [coca()] }, noite);
    const r = await alterarClienteDoPedido(db, camila, p.id, { clienteNome: 'Luciana Moraes', pagamentoCombinado: 'Pix na entrega' });
    expect(r).toMatchObject({ clienteNome: 'Luciana Moraes', pagamentoIntencao: 'Pix na entrega' });
    expect(r.eventos.at(-1)?.evento).toBe('Alterado: nome para Luciana Moraes; pagamento combinado para Pix na entrega');
    await expect(alterarClienteDoPedido(db, camila, p.id, { clienteNome: null })).rejects.toThrow(/nome do cliente/);
  });

  it('observação de item já enviado vai para a cozinha como alteração', async () => {
    const p = await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [c.calabresa], tamanhoId: c.g }] }, noite);
    const item = p.itens[0]?.id ?? '';
    const r = await alterarObservacao(db, camila, p.id, item, 'Sem cebola', noite);
    expect(r.itens[0]?.observacao).toBe('Sem cebola');
    expect(r.eventos.at(-1)?.evento).toBe('Observação de Calabresa, Grande: Sem cebola');
    expect((await comandas(p.id)).at(-1)).toEqual({ tipo: 'alteracao', aviso: 'Observação nova' });
  });
});

it('histórico por data separa os dias no horário do restaurante e conta pedidos abertos', async () => {
  await db.updateTable('pessoa').set({ pin_hash: await hashPin('2580'), pin_provisorio: false }).where('id', '=', camila.id).execute();
  const { token } = await entrar(db, acessoTeste, camila.id, '2580');
  const app = buildApp({ db, acesso: acessoTeste });
  const consultar = (data: string) => app.inject({ method: 'GET', url: '/pedidos/historico?data=' + data, headers: { authorization: 'Bearer ' + token } });
  try {
    const p = await criarPedido(db, camila, { canal: 'balcao', itens: [coca()] }, new Date('2026-11-28T02:59:00Z'));
    await cancelarPedido(db, dono, p.id, 'teste');
    await criarPedido(db, camila, { canal: 'balcao', itens: [coca()] }, new Date('2026-11-28T03:00:00Z'));
    expect((await consultar('2026-11-27')).json()).toMatchObject({ totalNoDia: 1, pedidos: [{ numero: p.numero, etapa: 'cancelado' }] });
    expect((await consultar('2026-11-28')).json()).toEqual({ totalNoDia: 1, pedidos: [] });
    expect((await consultar('2026-11-31')).statusCode).toBe(400);
  } finally { await app.close(); }
});

describe('avisos ao vivo (D-08)', () => {
  it('a tela aberta recebe um aviso quando um pedido muda', async () => {
    await db.updateTable('pessoa').set({ pin_hash: await hashPin('2580'), pin_provisorio: false }).where('id', '=', camila.id).execute();
    const { token } = await entrar(db, acessoTeste, camila.id, '2580');
    const app = buildApp({ db, acesso: acessoTeste });
    const url = await app.listen({ port: 0, host: '127.0.0.1' });
    try {
      const res = await fetch(`${url}/eventos/pedidos`, { headers: { authorization: `Bearer ${token}` } });
      expect(res.headers.get('content-type')).toBe('text/event-stream');
      const leitor = res.body!.getReader();
      const ler = async () => new TextDecoder().decode((await leitor.read()).value);
      expect(await ler()).toContain('event: pronto');
      await criarPedido(db, camila, { canal: 'balcao', itens: [coca()] }, noite);
      expect(await ler()).toContain('event: pedidos');
      await leitor.cancel();
    } finally {
      await app.close();
    }
  });
});
