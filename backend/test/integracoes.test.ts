import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { criarPedidoDoCardapio, definirHorarios } from '../src/cardapio/cardapio.ts';
import { criarCategoria, criarProduto } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { comandasPendentes, enviarAvisosPendentes, marcarImpressa } from '../src/integracoes/eventos.ts';
import { definirMensagens, listaDeMensagens, MENSAGENS_PADRAO, montarMensagem, primeiroNome } from '../src/integracoes/mensagens.ts';
import { evolution, responderMensagem, saudacao, segredoDoWebhook, webhookConfere, type EstadoWhatsapp } from '../src/integracoes/whatsapp.ts';
import { marcarDesconexaoProposital, pedidoDoContato, quedaAvisada, resumoDoWhatsapp, TEXTO_PARAR, TEXTO_VOLTAR, vigiarWhatsapp } from '../src/integracoes/whatsappSaude.ts';
import { montarAviso } from '../src/integracoes/push.ts';
import { painel } from '../src/relatorios/relatorios.ts';
import { montarCupom, trocoPara, type ConteudoCupom } from '../src/integracoes/cupom.ts';
import { calcularTaxaEntrega, definirRegraDeEntrega, enderecoParaRota, faixasDaRegraAntiga, regraDeEntrega, rotaGoogle, taxaPelaDistancia, type CalculaRota } from '../src/integracoes/rota.ts';
import { buscaCep } from '../src/integracoes/cep.ts';
import { acrescentarItens, cancelarItem, cancelarPedido, criarPedido, mudarEtapa, recusarPedido, transferirMesa } from '../src/pedidos/pedidos.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let camila: Ator;
let marcos: Ator;
let coca: string;
let n = 0;
const chave = () => `integ-${++n}-${Date.now()}-abcdefgh`;
const quartaNoite = new Date('2026-12-02T23:00:00Z');
const REGRA = { faixas: faixasDaRegraAntiga({ baseCentavos: 800, kmBase: 3, porKmCentavos: 150, maxKm: 8 }), origem: 'Rua do Restaurante, 1' };
const rotaDe = (metros: number): CalculaRota => async () => ({ metros });
const rotaQueFalha: CalculaRota = async () => {
  throw new Error('OVER_QUERY_LIMIT');
};

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
  marcos = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Marcos', cargo: 'Entregador', perfil: 'entregador' })).pessoa.id);
  const cat = await criarCategoria(db, dono, { nome: 'Bebidas' });
  coca = (await criarProduto(db, dono, { categoriaId: cat.id, nome: 'Coca-Cola 2 L', tipo: 'item', vaiCozinha: true, precos: [{ tamanhoId: null, centavos: 1400 }] })).id;
  await definirRegraDeEntrega(db, dono, REGRA);
  await definirHorarios(db, dono, { turnos: [{ id: 'noite', nome: 'Noite', inicio: '18:00', fim: '23:30' }], dias: { '3': ['noite'] }, especiais: [] });
  await db.updateTable('parametro').set({ valor: 'false' }).where('chave', '=', 'cardapio_confirmacao_automatica').execute();
});

const coca1 = [{ quantidade: 1, sabores: [] as string[] }];
const delivery = (extra: Record<string, unknown> = {}) => ({ canal: 'delivery' as const, pagamentoCombinado: 'Pix na entrega', clienteNome: 'Luciana', endereco: 'Rua A, 10', itens: coca1.map((i) => ({ ...i, sabores: [coca] })), ...extra });

describe('endereço com CEP e cidades atendidas (CLI-004)', () => {
  it('ViaCEP preenche; se falhar, BrasilAPI; CEP inexistente devolve nada; a resposta fica guardada', async () => {
    const chamadas: string[] = [];
    const fetcher = (async (url: string) => {
      chamadas.push(url);
      if (url.includes('viacep') && url.includes('37500000')) return new Response(JSON.stringify({ logradouro: '', bairro: '', localidade: 'Itajubá', uf: 'MG' }));
      if (url.includes('viacep') && url.includes('37501000')) return new Response('fora', { status: 502 });
      if (url.includes('brasilapi')) return new Response(JSON.stringify({ street: 'Rua Coronel Pedro', neighborhood: 'Centro', city: 'Itajubá', state: 'MG' }));
      return new Response(JSON.stringify({ erro: true }));
    }) as typeof fetch;
    const busca = buscaCep(fetcher);
    expect(await busca('37500-000')).toEqual({ cep: '37500000', rua: '', bairro: '', cidade: 'Itajubá', uf: 'MG' });
    expect(await busca('37501000')).toMatchObject({ rua: 'Rua Coronel Pedro', bairro: 'Centro' });
    expect(await busca('99999999')).toBeNull();
    // Só a resposta do ViaCEP fica guardada; a da reserva é consultada de novo.
    const antes = chamadas.length;
    await busca('37500000');
    expect(chamadas.length).toBe(antes);
    await busca('37501000');
    expect(chamadas.length).toBe(antes + 2);
  });

  it('outra cidade: a equipe só segue com taxa e motivo; o cardápio não aceita; a referência não vai para a rota', async () => {
    await definirRegraDeEntrega(db, dono, { ...REGRA, cidades: ['Itajubá'] });
    expect(await calcularTaxaEntrega(db, 'Rua A, 10', null, 'itajuba')).toMatchObject({ tipo: 'manual' });
    expect(await calcularTaxaEntrega(db, 'Rua A, 10', null, 'Piranguinho')).toEqual({ tipo: 'fora_da_cidade', cidade: 'Piranguinho' });
    await expect(criarPedido(db, camila, delivery({ enderecoCidade: 'Piranguinho', taxaEntregaCentavos: 1500 }))).rejects.toMatchObject({ code: 'fora_da_cidade' });
    const p = await criarPedido(db, camila, delivery({ enderecoCidade: 'Piranguinho', taxaEntregaCentavos: 1500, taxaEntregaMotivo: 'cliente antigo' }));
    expect(p).toMatchObject({ taxaEntrega: 1500, taxaEntregaManual: true });
    expect(enderecoParaRota('Rua A, 10 - Centro, Itajubá/MG (Ref.: casa azul)')).toBe('Rua A, 10 - Centro, Itajubá/MG');
    const destinos: string[] = [];
    const rota: CalculaRota = async (_o, d) => (destinos.push(d), { metros: 1000 });
    await calcularTaxaEntrega(db, 'Rua A, 10 - Centro, Itajubá/MG (Ref.: casa azul)', rota, 'Itajubá');
    expect(destinos).toEqual(['Rua A, 10 - Centro, Itajubá/MG']);
  });
});

describe('taxa pela rota (EST-02, FIN-040, INT-001)', () => {
  it('base até 3 km e adicional por km excedente, arredondado para cima', () => {
    expect(taxaPelaDistancia(2900, REGRA)).toBe(800);
    expect(taxaPelaDistancia(3000, REGRA)).toBe(800);
    expect(taxaPelaDistancia(3001, REGRA)).toBe(950);
    expect(taxaPelaDistancia(5200, REGRA)).toBe(800 + 3 * 150);
    expect(taxaPelaDistancia(8000, REGRA)).toBe(800 + 5 * 150);
    expect(taxaPelaDistancia(8001, REGRA)).toBeNull();
  });

  it('faixas livres: cada uma vale de onde a anterior termina até o seu limite', async () => {
    const faixas = [{ ateKm: 2.5, taxaCentavos: 700 }, { ateKm: 1.5, taxaCentavos: 500 }, { ateKm: 2, taxaCentavos: 600 }];
    const r = await definirRegraDeEntrega(db, dono, { ...REGRA, faixas });
    expect(r.faixas.map((f) => f.ateKm)).toEqual([1.5, 2, 2.5]);
    expect(taxaPelaDistancia(0, r)).toBe(500);
    expect(taxaPelaDistancia(1500, r)).toBe(500);
    expect(taxaPelaDistancia(1501, r)).toBe(600);
    expect(taxaPelaDistancia(2100, r)).toBe(700);
    expect(taxaPelaDistancia(2501, r)).toBeNull();
    const p = await criarPedido(db, camila, delivery(), new Date(), rotaDe(1800));
    expect(p).toMatchObject({ taxaEntrega: 600, taxaEntregaManual: false, distanciaMetros: 1800 });
    await expect(criarPedido(db, camila, delivery(), new Date(), rotaDe(2600))).rejects.toMatchObject({ code: 'fora_da_area' });
    await expect(definirRegraDeEntrega(db, dono, { ...REGRA, faixas: [{ ateKm: 2, taxaCentavos: 600 }, { ateKm: 3, taxaCentavos: 500 }] })).rejects.toMatchObject({ code: 'dados_invalidos' });
    await expect(definirRegraDeEntrega(db, dono, { ...REGRA, faixas: [{ ateKm: 2, taxaCentavos: 600 }, { ateKm: 2, taxaCentavos: 700 }] })).rejects.toMatchObject({ code: 'dados_invalidos' });
  });

  it('a regra antiga (base + por km) salva no banco vira faixas que cobram o mesmo', async () => {
    const antiga = JSON.stringify({ baseCentavos: 800, kmBase: 1.5, porKmCentavos: 150, maxKm: 4, origem: 'Rua do Restaurante, 1', cidades: [] });
    await db.updateTable('parametro').set({ valor: antiga }).where('chave', '=', 'entrega_regra').execute();
    const r = await regraDeEntrega(db);
    expect(r.faixas).toEqual([
      { ateKm: 1.5, taxaCentavos: 800 },
      { ateKm: 2.5, taxaCentavos: 950 },
      { ateKm: 3.5, taxaCentavos: 1100 },
      { ateKm: 4, taxaCentavos: 1250 },
    ]);
    expect(r.origem).toBe('Rua do Restaurante, 1');
  });

  it('com a rota funcionando, a taxa é a calculada e a informada à mão é ignorada', async () => {
    const p = await criarPedido(db, camila, delivery({ taxaEntregaCentavos: 100, taxaEntregaMotivo: 'quero mais barato' }), new Date(), rotaDe(4500));
    expect(p).toMatchObject({ taxaEntrega: 1100, taxaEntregaManual: false, distanciaMetros: 4500 });
  });

  it('fora da área: recusado, a não ser que a equipe libere com taxa e motivo', async () => {
    await expect(criarPedido(db, camila, delivery(), new Date(), rotaDe(9500))).rejects.toMatchObject({ code: 'fora_da_area' });
    const p = await criarPedido(db, camila, delivery({ taxaEntregaCentavos: 2000, taxaEntregaMotivo: 'cliente antigo' }), new Date(), rotaDe(9500));
    expect(p).toMatchObject({ taxaEntrega: 2000, taxaEntregaManual: true });
  });

  it('com o cálculo falhando, vale a taxa informada, marcada como manual com o motivo', async () => {
    await expect(criarPedido(db, camila, delivery(), new Date(), rotaQueFalha)).rejects.toMatchObject({ code: 'taxa_obrigatoria' });
    const p = await criarPedido(db, camila, delivery({ taxaEntregaCentavos: 900 }), new Date(), rotaQueFalha);
    expect(p).toMatchObject({ taxaEntrega: 900, taxaEntregaManual: true });
    const motivo = await db.selectFrom('pedido').select('taxa_entrega_motivo').where('id', '=', p.id).executeTakeFirstOrThrow();
    expect(motivo.taxa_entrega_motivo).toMatch(/OVER_QUERY_LIMIT/);
  });

  it('sem chave ou sem origem, o resultado é manual com o motivo', async () => {
    expect(await calcularTaxaEntrega(db, 'Rua A', null)).toMatchObject({ tipo: 'manual', motivo: expect.stringMatching(/sem chave/) });
    await definirRegraDeEntrega(db, dono, { ...REGRA, origem: '' });
    expect(await calcularTaxaEntrega(db, 'Rua A', rotaDe(1000))).toMatchObject({ tipo: 'manual', motivo: expect.stringMatching(/restaurante não configurado/) });
    await expect(definirRegraDeEntrega(db, camila, REGRA)).rejects.toMatchObject({ code: 'sem_permissao' });
  });

  it('cliente do Google lê a distância e trata endereço não encontrado', async () => {
    // Routes API (computeRouteMatrix): chave e campos no cabeçalho, endereços no corpo, sem trânsito.
    let pedido: { url: string; init: RequestInit } | null = null;
    const ok = rotaGoogle('k', (async (url: string, init: RequestInit) => {
      pedido = { url, init };
      return new Response(JSON.stringify([{ originIndex: 0, destinationIndex: 0, status: {}, condition: 'ROUTE_EXISTS', distanceMeters: 4321 }]));
    }) as unknown as typeof fetch);
    expect(await ok('Rua do Restaurante, 1', 'Rua A, 10')).toEqual({ metros: 4321 });
    expect(pedido!.url).toContain('routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix');
    expect((pedido!.init.headers as Record<string, string>)['x-goog-api-key']).toBe('k');
    expect(JSON.parse(pedido!.init.body as string)).toMatchObject({ origins: [{ waypoint: { address: 'Rua do Restaurante, 1' } }], destinations: [{ waypoint: { address: 'Rua A, 10' } }], travelMode: 'DRIVE', routingPreference: 'TRAFFIC_UNAWARE' });
    const nao = rotaGoogle('k', (async () => new Response(JSON.stringify([{ originIndex: 0, destinationIndex: 0, status: {}, condition: 'ROUTE_NOT_FOUND' }]))) as typeof fetch);
    await expect(nao('a', 'b')).rejects.toThrow(/ROUTE_NOT_FOUND/);
    const negado = rotaGoogle('k', (async () => new Response(JSON.stringify({ error: { status: 'PERMISSION_DENIED' } }), { status: 403 })) as typeof fetch);
    await expect(negado('a', 'b')).rejects.toThrow(/403 \(PERMISSION_DENIED\)/);
  });

  it('cardápio: pela rota, ou recusa fora da área', async () => {
    const base = { modo: 'delivery' as const, nome: 'Luciana', telefone: '35998124470', endereco: 'Rua A, 10', pagamento: 'pix' as const, itens: [{ quantidade: 1, sabores: [coca] }] };
    expect((await criarPedidoDoCardapio(db, { ...base, chave: chave() }, quartaNoite, rotaDe(4000))).total).toBe(1400 + 950);
    await expect(criarPedidoDoCardapio(db, { ...base, chave: chave() }, quartaNoite, rotaDe(12000))).rejects.toMatchObject({ code: 'fora_da_area' });
  });
});

describe('comandas na Celark do caixa (INT-003)', () => {
  it('pedido novo, acréscimo, item cancelado e mudança de mesa saem na fila', async () => {
    const p = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Sônia', itens: [{ quantidade: 2, sabores: [coca], observacao: 'bem gelada' }] }, new Date(), null);
    await acrescentarItens(db, camila, p.id, [{ quantidade: 1, sabores: [coca] }]);
    await cancelarItem(db, dono, p.id, p.itens[0]!.id, 1, 'cliente desistiu');
    const m = await criarPedido(db, camila, { canal: 'salao', mesa: 3, itens: [{ quantidade: 1, sabores: [coca] }] }, new Date(), null);
    await transferirMesa(db, dono, 3, 5, 'sol na mesa');
    const fila = await comandasPendentes(db);
    expect(fila.map((c) => [c.tipo, c.conteudo.numero])).toEqual([
      ['novo', p.numero],
      ['acrescimo', p.numero],
      ['cancelamento', p.numero],
      ['novo', m.numero],
      ['mudanca_mesa', m.numero],
    ]);
    expect(fila[0]!.conteudo).toMatchObject({ onde: 'Balcão', cliente: 'Sônia', itens: [{ quantidade: 2, descricao: 'Coca-Cola 2 L', observacao: 'bem gelada' }] });
    expect(fila[2]!.conteudo).toMatchObject({ itens: [{ quantidade: 1 }], aviso: 'Cancelado: cliente desistiu' });
    expect(fila[4]!.conteudo.aviso).toBe('Mudou da mesa 3 para a mesa 5');
    // Cada comanda sai uma vez, mesmo com dois computadores.
    expect(await marcarImpressa(db, fila[0]!.id, dono.id)).toBe(true);
    expect(await marcarImpressa(db, fila[0]!.id, camila.id)).toBe(false);
    expect(await comandasPendentes(db)).toHaveLength(4);
  });

  it('pedido do cardápio só imprime quando a equipe confirma; cancelar antes disso não imprime', async () => {
    const base = { modo: 'retirada' as const, nome: 'Luciana', telefone: '35998124470', pagamento: 'pix' as const, itens: [{ quantidade: 1, sabores: [coca] }] };
    await criarPedidoDoCardapio(db, { ...base, chave: chave() }, quartaNoite, null);
    expect(await comandasPendentes(db)).toHaveLength(0);
    const p = await db.selectFrom('pedido').select('id').executeTakeFirstOrThrow();
    await cancelarPedido(db, dono, p.id, 'duplicado');
    expect(await comandasPendentes(db)).toHaveLength(0);
    const k = chave();
    await criarPedidoDoCardapio(db, { ...base, chave: k }, quartaNoite, null);
    const q = await db.selectFrom('pedido').select('id').where('chave_publica', '=', k).executeTakeFirstOrThrow();
    await mudarEtapa(db, camila, q.id, 'preparo');
    expect((await comandasPendentes(db)).map((c) => c.tipo)).toEqual(['novo']);
  });
});

describe('cupom do cliente na bobina de 80 mm (INT-004)', () => {
  it('lê o troco do pagamento combinado', () => {
    expect(trocoPara('Dinheiro na entrega, troco para 150,00')).toBe(15000);
    expect(trocoPara('dinheiro, troco pra R$ 100')).toBe(10000);
    expect(trocoPara('Troco p/ 1.000,00')).toBe(100000);
    expect(trocoPara('Pix na entrega')).toBeNull();
    expect(trocoPara('Dinheiro, sem troco')).toBeNull();
    expect(trocoPara(null)).toBeNull();
  });

  it('o delivery despachado põe o cupom na fila, com cliente, observações, a receber e troco', async () => {
    const dados = JSON.stringify({ nome: 'Dois Corações', cnpj: '12.345.678/0001-90', endereco: 'Rua do Restaurante, 1', telefone: '(35) 3333-4444' });
    await db.insertInto('parametro').values({ chave: 'restaurante', valor: dados }).onConflict((oc) => oc.column('chave').doUpdateSet({ valor: dados })).execute();
    const p = await criarPedido(
      db,
      camila,
      { canal: 'delivery', clienteNome: 'Luciana', clienteTelefone: '(35) 99812-4470', endereco: 'Rua A, 10, Centro', observacao: 'Interfone quebrado, ligar', pagamentoCombinado: 'Dinheiro na entrega, troco para 50,00', taxaEntregaCentavos: 600, itens: [{ quantidade: 2, sabores: [coca], observacao: 'bem gelada' }] },
      new Date(),
      null,
    );
    await mudarEtapa(db, camila, p.id, 'pronto');
    expect((await comandasPendentes(db)).map((c) => c.tipo)).toEqual(['novo']);
    await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id });
    const fila = await comandasPendentes(db);
    expect(fila.map((c) => c.tipo)).toEqual(['novo', 'cupom']);
    const cupom = fila[1]!.conteudo as unknown as ConteudoCupom;
    expect(cupom).toMatchObject({
      restaurante: { nome: 'Dois Corações', cnpj: '12.345.678/0001-90' },
      titulo: `Pedido #${p.numero}`,
      tipo: 'Delivery',
      cliente: { nome: 'Luciana', telefone: '(35) 99812-4470', endereco: 'Rua A, 10, Centro' },
      itens: [{ quantidade: 2, descricao: 'Coca-Cola 2 L', observacao: 'bem gelada', total: 2800 }],
      observacao: 'Interfone quebrado, ligar',
      totais: [
        { rotulo: 'Subtotal', valor: 2800 },
        { rotulo: 'Taxa de entrega', valor: 600 },
        { rotulo: 'Total', valor: 3400 },
      ],
      pagamentos: [],
      aReceber: { valor: 3400, combinado: 'Dinheiro na entrega, troco para 50,00', levarTroco: 1600 },
    });
    // O botão "Imprimir cupom" monta o mesmo, sem cliente fora do delivery.
    const balcao = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Sônia', itens: [{ quantidade: 1, sabores: [coca] }] }, new Date(), null);
    expect(await montarCupom(db, { tipo: 'pedido', id: balcao.id })).toMatchObject({ tipo: 'Balcão', cliente: null, aReceber: { valor: 1400, combinado: null, levarTroco: null } });
  });

  it('despachado pelo PDV da loja, o cupom sai lá e não vai para a fila da Celark (INT-005)', async () => {
    const p = await criarPedido(db, camila, { canal: 'delivery', clienteNome: 'Luciana', clienteTelefone: '(35) 99812-4470', endereco: 'Rua A, 10, Centro', pagamentoCombinado: 'Pix', taxaEntregaCentavos: 600, itens: [{ quantidade: 1, sabores: [coca] }] }, new Date(), null);
    await mudarEtapa(db, camila, p.id, 'pronto');
    await mudarEtapa(db, camila, p.id, 'entrega', { entregadorId: marcos.id, cupomAqui: true });
    expect((await comandasPendentes(db)).filter((c) => c.tipo === 'cupom')).toHaveLength(0);
  });
});

describe('avisos pelo WhatsApp (D-13, INT-002)', () => {
  const pedidoComAceite = async (modo: 'retirada' | 'delivery', whatsapp = true) => {
    const k = chave();
    await criarPedidoDoCardapio(db, { chave: k, modo, nome: 'Luciana', telefone: '(35) 99812-4470', endereco: 'Rua A, 10', pagamento: 'pix', whatsapp, itens: [{ quantidade: 1, sabores: [coca] }] }, quartaNoite, rotaDe(1000));
    return (await db.selectFrom('pedido').select('id').where('chave_publica', '=', k).executeTakeFirstOrThrow()).id;
  };
  const eventos = async (id: string) => (await db.selectFrom('notificacao').select('evento').where('pedido_id', '=', id).orderBy('criada_em').execute()).map((x) => x.evento);

  it('confirmado, alterado, saiu; pronto só na retirada; recusado e cancelado', async () => {
    const d = await pedidoComAceite('delivery');
    await mudarEtapa(db, camila, d, 'preparo');
    await acrescentarItens(db, camila, d, [{ quantidade: 1, sabores: [coca] }]);
    await mudarEtapa(db, camila, d, 'pronto');
    await mudarEtapa(db, camila, d, 'entrega', { entregadorId: marcos.id });
    expect(await eventos(d)).toEqual(['confirmado', 'alterado', 'saiu']);
    const r = await pedidoComAceite('retirada');
    await mudarEtapa(db, camila, r, 'preparo');
    await mudarEtapa(db, camila, r, 'pronto');
    expect(await eventos(r)).toEqual(['confirmado', 'pronto']);
    const x = await pedidoComAceite('retirada');
    await recusarPedido(db, dono, x, 'Restaurante fechando');
    expect(await eventos(x)).toEqual(['recusado']);
    const c = await pedidoComAceite('retirada');
    await mudarEtapa(db, camila, c, 'preparo');
    await cancelarPedido(db, dono, c, 'cliente desistiu');
    expect(await eventos(c)).toEqual(['confirmado', 'cancelado']);
  });

  it('sem o aceite do cliente, nenhum aviso', async () => {
    const d = await pedidoComAceite('retirada', false);
    await mudarEtapa(db, camila, d, 'preparo');
    expect(await eventos(d)).toEqual([]);
  });

  const primeiro = () => 0;

  it('envio: desligado fica registrado; falha tenta 3 vezes; sucesso guarda o id, a versão e o texto', async () => {
    const a = await pedidoComAceite('retirada');
    await mudarEtapa(db, camila, a, 'preparo');
    await enviarAvisosPendentes(db, null);
    expect(await db.selectFrom('notificacao').select(['situacao', 'erro']).where('pedido_id', '=', a).executeTakeFirstOrThrow()).toMatchObject({ situacao: 'desligada' });

    const b = await pedidoComAceite('retirada');
    await mudarEtapa(db, camila, b, 'preparo');
    const falha = async (): Promise<string> => {
      throw new Error('WhatsApp respondeu 500');
    };
    for (let i = 0; i < 3; i++) await enviarAvisosPendentes(db, { enviarTexto: falha, enviarImagem: falha });
    expect(await db.selectFrom('notificacao').select(['situacao', 'tentativas', 'erro']).where('pedido_id', '=', b).executeTakeFirstOrThrow()).toMatchObject({ situacao: 'falhou', tentativas: 3, erro: 'WhatsApp respondeu 500' });

    const c = await pedidoComAceite('retirada');
    await mudarEtapa(db, camila, c, 'preparo');
    const enviados: Array<[string, string]> = [];
    await enviarAvisosPendentes(db, { enviarTexto: async (tel, texto) => (enviados.push([tel, texto]), 'MSG1'), enviarImagem: falha }, 'https://site.test', undefined, primeiro);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]![0]).toBe('35998124470');
    expect(enviados[0]![1]).toMatch(/^Oi, Luciana! Recebemos seu pedido nº \d+ e ele já foi pra cozinha 😊\nDá pra acompanhar por aqui:\nhttps:\/\/site\.test\/cardapio\?pedido=integ-/);
    const salvo = await db.selectFrom('notificacao').select(['situacao', 'mensagem_id', 'modelo', 'texto']).where('pedido_id', '=', c).executeTakeFirstOrThrow();
    expect(salvo).toMatchObject({ situacao: 'enviada', mensagem_id: 'MSG1', texto: enviados[0]![1] });
    expect(salvo.modelo).toHaveLength(12);
  });

  it('o mesmo cliente não recebe a mesma versão duas vezes seguidas', async () => {
    const textos: string[] = [];
    const wa = { enviarTexto: async (_t: string, texto: string) => (textos.push(texto), 'M'), enviarImagem: async () => 'I' };
    for (let i = 0; i < 3; i++) {
      const p = await pedidoComAceite('retirada');
      await mudarEtapa(db, camila, p, 'preparo');
      await enviarAvisosPendentes(db, wa, 'https://site.test', undefined, primeiro);
    }
    const versao = (t: string) => t.replace(/\d+/g, '#').replace(/pedido=\S+/, '');
    expect(versao(textos[1]!)).not.toBe(versao(textos[0]!));
    expect(versao(textos[2]!)).not.toBe(versao(textos[1]!));
    // Sorteio fixo no começo da lista: alterna entre as duas primeiras versões.
    expect(versao(textos[2]!)).toBe(versao(textos[0]!));
  });

  it('cliente de casa (3 pedidos entregues) recebe o confirmado especial', async () => {
    for (let i = 0; i < 3; i++) await pedidoComAceite('retirada');
    await db.updateTable('pedido').set({ etapa: 'concluido' }).execute();
    await db.deleteFrom('notificacao').execute();
    await definirMensagens(db, dono, { tipo: 'confirmado_fiel', mensagens: ['{nome}, você de novo! ❤️ Pedido nº {numero} confirmado.'] });
    const p = await pedidoComAceite('retirada');
    await mudarEtapa(db, camila, p, 'preparo');
    const textos: string[] = [];
    await enviarAvisosPendentes(db, { enviarTexto: async (_t, texto) => (textos.push(texto), 'M'), enviarImagem: async () => 'I' }, 'https://site.test');
    expect(textos).toEqual([expect.stringMatching(/^Luciana, você de novo! ❤️ Pedido nº \d+ confirmado\.$/)]);
  });

  it('saiu para entrega com a foto do entregador; se a foto falhar, vai em texto com o nome dele', async () => {
    await db.updateTable('pessoa').set({ foto: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg', apelido: 'Marquinhos' }).where('id', '=', marcos.id).execute();
    const d = await pedidoComAceite('delivery');
    await mudarEtapa(db, camila, d, 'preparo');
    await mudarEtapa(db, camila, d, 'pronto');
    await mudarEtapa(db, camila, d, 'entrega', { entregadorId: marcos.id });
    const fotos: string[] = [];
    const textos: string[] = [];
    await enviarAvisosPendentes(
      db,
      {
        enviarTexto: async (_t, texto) => (textos.push(texto), 'T'),
        enviarImagem: async (_t, imagem) => {
          fotos.push(imagem);
          throw new Error('imagem recusada');
        },
      },
      'https://site.test',
      'https://site.test/api',
      primeiro,
    );
    expect(fotos).toEqual(['https://site.test/api/fotos/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg']);
    expect(textos.at(-1)).toBe('Luciana, seu pedido acabou de sair! O Marquinhos já está a caminho 🛵');
  });

  it('montar: só versões com todos os dados; saudação com maiúscula só ao abrir a frase', () => {
    const modelos = ['{nome}, seu pedido nº {numero} saiu com o {entregador}!', 'Seu pedido nº {numero} saiu!'];
    expect(montarMensagem(modelos, { numero: '7', nome: 'Lu' }, null, primeiro).texto).toBe('Seu pedido nº 7 saiu!');
    expect(montarMensagem(modelos, { numero: '7', nome: 'Lu', entregador: 'Zé' }, null, primeiro).texto).toBe('Lu, seu pedido nº 7 saiu com o Zé!');
    expect(montarMensagem(['Oi, {nome}, {saudacao}!'], { nome: 'Lu', saudacao: 'Boa noite' }).texto).toBe('Oi, Lu, boa noite!');
    expect(montarMensagem(['{saudacao}, {nome}! Tudo bem?'], { nome: 'Lu', saudacao: 'Bom dia' }).texto).toBe('Bom dia, Lu! Tudo bem?');
    // Sem versão completa: tira o que ficou vazio sem deixar vírgula sobrando.
    expect(montarMensagem(['Oi, {nome}! Pedido {numero} cancelado.\nMotivo: {motivo}'], { numero: '9' }).texto).toBe('Oi! Pedido 9 cancelado.');
    expect(primeiroNome('  luciana SOUZA')).toBe('Luciana');
    expect(primeiroNome('🍕🍕')).toBeNull();
  });

  it('textos do sistema: muitas versões, e cada situação tem versões sem o nome', () => {
    for (const [tipo, lista] of Object.entries(MENSAGENS_PADRAO)) {
      expect(lista.length, tipo).toBeGreaterThanOrEqual(5);
      expect(lista.some((m) => !m.includes('{nome}')), tipo).toBe(true);
      expect(new Set(lista).size, tipo).toBe(lista.length);
    }
  });

  it('proprietário edita as versões; marcador errado e quem não é proprietário são recusados', async () => {
    await definirMensagens(db, dono, { tipo: 'pronto', mensagens: ['  {nome}, tá prontinho! ', '{nome}, tá prontinho!', 'Pode vir, {nome}!'] });
    const lista = (await listaDeMensagens(db, dono)).tipos.find((t) => t.id === 'pronto')!;
    expect(lista).toMatchObject({ padrao: false, mensagens: ['{nome}, tá prontinho!', 'Pode vir, {nome}!'] });
    await expect(definirMensagens(db, dono, { tipo: 'pronto', mensagens: ['Saiu com {entregador}'] })).rejects.toThrow('{entregador} não pode ser usado');
    await expect(definirMensagens(db, dono, { tipo: 'saudacao', mensagens: ['Oi, {nome}!'] })).rejects.toThrow('{link}');
    await expect(definirMensagens(db, camila, { tipo: 'pronto', mensagens: ['Oi'] })).rejects.toThrow('proprietários');
    // Lista vazia volta aos textos do sistema.
    await definirMensagens(db, dono, { tipo: 'pronto', mensagens: [] });
    expect((await listaDeMensagens(db, dono)).tipos.find((t) => t.id === 'pronto')).toMatchObject({ padrao: true, mensagens: MENSAGENS_PADRAO.pronto });
  });

  it('cliente do Evolution: texto, imagem, número com 55 e erro legível', async () => {
    const chamadas: Array<{ url: string; corpo: unknown; chave: string | null }> = [];
    const fetcher = (async (url: string, init?: RequestInit) => {
      chamadas.push({ url, corpo: init?.body ? JSON.parse(String(init.body)) : null, chave: new Headers(init?.headers).get('apikey') });
      if (url.includes('sendMedia')) return new Response(JSON.stringify({ response: { message: ['jpeg inválido'] } }), { status: 400 });
      return new Response(JSON.stringify({ key: { id: 'ABC' } }), { status: 201 });
    }) as typeof fetch;
    const wa = evolution({ url: 'http://evo:8080/', chave: 'k', instancia: 'dc' }, fetcher);
    expect(await wa.enviarTexto('(35) 99812-4470', 'oi')).toBe('ABC');
    expect(await wa.enviarTexto('553598124470@s.whatsapp.net', 'oi')).toBe('ABC');
    await expect(wa.enviarImagem('35998124470', 'https://x/f.jpg', 'saiu')).rejects.toThrow('WhatsApp respondeu 400: ["jpeg inválido"]');
    expect(chamadas.map((c) => [c.url, (c.corpo as { number: string }).number, c.chave])).toEqual([
      ['http://evo:8080/message/sendText/dc', '5535998124470', 'k'],
      ['http://evo:8080/message/sendText/dc', '553598124470@s.whatsapp.net', 'k'],
      ['http://evo:8080/message/sendMedia/dc', '5535998124470', 'k'],
    ]);
  });
});

describe('resposta a quem escreve no WhatsApp (INT-002)', () => {
  const SITE = 'https://site.test';
  const primeiro = () => 0;
  const msg = (remoteJid: string, extra: Record<string, unknown> = {}) => ({ event: 'messages.upsert', instance: 'dc', data: { key: { remoteJid, fromMe: false, id: 'X' }, pushName: 'luciana souza', messageType: 'conversation', ...extra } });
  const LU = '553598124470@s.whatsapp.net';
  const manha = new Date('2026-12-02T13:30:00Z'); // quarta, 10h30 em Brasília

  it('saudação pelo horário de Brasília', () => {
    expect(saudacao(new Date('2026-12-02T10:00:00Z'))).toBe('Bom dia'); // 7h
    expect(saudacao(new Date('2026-12-02T15:00:00Z'))).toBe('Boa tarde'); // 12h
    expect(saudacao(new Date('2026-12-02T21:30:00Z'))).toBe('Boa noite'); // 18h30
    expect(saudacao(new Date('2026-12-03T05:00:00Z'))).toBe('Boa noite'); // 2h
  });

  it('aberto: cumprimenta pelo nome e manda o cardápio; só uma vez a cada 12 horas; depois, outra versão', async () => {
    await definirHorarios(db, dono, { turnos: [{ id: 'dia', nome: 'Dia', inicio: '10:00', fim: '23:30' }], dias: { '3': ['dia'] }, especiais: [] });
    const enviados: Array<[string, string]> = [];
    const wa = { enviarTexto: async (d: string, t: string) => (enviados.push([d, t]), 'M') };
    expect(await responderMensagem(db, wa, msg(LU), SITE, manha, primeiro)).toMatchObject({ acao: 'responder' });
    expect(enviados).toEqual([[LU, 'Bom dia, Luciana! Tudo bem? 😊\nPra fazer seu pedido é só abrir nosso cardápio:\nhttps://site.test/cardapio']]);
    // Mais mensagens na mesma conversa: nada.
    expect(await responderMensagem(db, wa, msg(LU), SITE, new Date(manha.getTime() + 60_000))).toMatchObject({ acao: 'ignorar' });
    expect(await responderMensagem(db, wa, msg(LU), SITE, new Date(manha.getTime() + 11 * 3600_000))).toMatchObject({ acao: 'ignorar' });
    // Duas mensagens ao mesmo tempo, de outro contato: uma só resposta.
    const OUTRO = '5511988887777@s.whatsapp.net';
    await Promise.all([responderMensagem(db, wa, msg(OUTRO), SITE, manha), responderMensagem(db, wa, msg(OUTRO), SITE, manha)]);
    expect(enviados.filter(([d]) => d === OUTRO)).toHaveLength(1);
    // Passadas 12 horas, cumprimenta de novo (22h30, boa noite), com outra versão.
    expect(await responderMensagem(db, wa, msg(LU), SITE, new Date(manha.getTime() + 12 * 3600_000 + 60_000), primeiro)).toMatchObject({ acao: 'responder' });
    expect(enviados.at(-1)![1]).toBe('Oi, Luciana, boa noite! Que bom falar com você 😊\nNosso cardápio tá aqui, é só escolher e pedir:\nhttps://site.test/cardapio');
  });

  it('fechado, grupo, status, mensagem do restaurante e outros eventos: não responde', async () => {
    const wa = { enviarTexto: async () => 'M' };
    // Quarta 10h30, e só abre às 18h.
    expect(await responderMensagem(db, wa, msg(LU), SITE, manha)).toEqual({ acao: 'ignorar', motivo: 'fechado' });
    expect(await responderMensagem(db, wa, msg('120363000000000000@g.us'), SITE, quartaNoite)).toMatchObject({ acao: 'ignorar' });
    expect(await responderMensagem(db, wa, msg('status@broadcast'), SITE, quartaNoite)).toMatchObject({ acao: 'ignorar' });
    expect(await responderMensagem(db, wa, { ...msg(LU), event: 'messages.update' }, SITE, quartaNoite)).toMatchObject({ acao: 'ignorar' });
    // A equipe respondeu pelo celular: o sistema não cumprimenta no meio da conversa.
    await responderMensagem(db, wa, { ...msg(LU), data: { key: { remoteJid: LU, fromMe: true } } }, SITE, quartaNoite);
    expect(await responderMensagem(db, wa, msg(LU), SITE, new Date(quartaNoite.getTime() + 60_000))).toMatchObject({ acao: 'ignorar' });
  });

  it('com pedido em andamento, manda o link do pedido; sem nome, uma versão sem nome; sem o número (@lid), o cardápio', async () => {
    const k = chave();
    await criarPedidoDoCardapio(db, { chave: k, modo: 'retirada', nome: 'Luciana', telefone: '(35) 99812-4470', endereco: '', pagamento: 'pix', whatsapp: false, itens: [{ quantidade: 1, sabores: [coca] }] }, quartaNoite, rotaDe(1000));
    const textos: string[] = [];
    const wa = { enviarTexto: async (_d: string, t: string) => (textos.push(t), 'M') };
    // O WhatsApp manda o celular antigo sem o 9: ainda é a Luciana.
    await responderMensagem(db, wa, msg(LU, { pushName: '🍕🍕' }), SITE, quartaNoite, primeiro);
    expect(textos[0]).toMatch(new RegExp(`^Boa noite! Seu pedido nº \\d+ está esperando a nossa confirmação 😊\\nAcompanhe por aqui:\\nhttps://site\\.test/cardapio\\?pedido=${k}$`));
    await responderMensagem(db, wa, msg('123456789012345@lid'), SITE, quartaNoite, primeiro);
    expect(textos[1]).toMatch(/cardápio:\nhttps:\/\/site\.test\/cardapio$/);
  });

  it('falha no envio devolve a vez para a próxima mensagem', async () => {
    let falhar = true;
    const wa = {
      enviarTexto: async () => {
        if (falhar) throw new Error('desconectado');
        return 'M';
      },
    };
    await expect(responderMensagem(db, wa, msg(LU), SITE, quartaNoite)).rejects.toThrow('desconectado');
    falhar = false;
    expect(await responderMensagem(db, wa, msg(LU), SITE, new Date(quartaNoite.getTime() + 60_000))).toMatchObject({ acao: 'responder' });
  });

  it('webhook só com a senha certa', () => {
    expect(webhookConfere(segredoDoWebhook('k'), 'k')).toBe(true);
    expect(webhookConfere(segredoDoWebhook('outra'), 'k')).toBe(false);
    expect(webhookConfere(undefined, 'k')).toBe(false);
  });
});

describe('cuidados com o WhatsApp (INT-002): vigia, resumo e "parar"', () => {
  const SITE = 'https://site.test';
  const LU = '553598124470@s.whatsapp.net';
  const texto = (remoteJid: string, t: string) => ({ event: 'messages.upsert', data: { key: { remoteJid, fromMe: false }, pushName: 'Luciana', messageType: 'conversation', message: { conversation: t } } });
  const comEstado = (...estados: Array<EstadoWhatsapp | 'erro'>) => {
    let i = 0;
    return {
      estado: async (): Promise<EstadoWhatsapp> => {
        const e = estados[Math.min(i++, estados.length - 1)];
        if (e === 'erro') throw new Error('Evolution fora do ar');
        return e!;
      },
    };
  };
  const min = (m: number) => new Date(quartaNoite.getTime() + m * 60_000);

  it('vigia: antes da primeira conexão não avisa; queda de 3 minutos avisa uma vez; a volta também', async () => {
    const avisos: string[] = [];
    const avisar = async (a: string) => avisos.push(a);
    const wa = comEstado('desconectado', 'conectado', 'conectando', 'erro', 'desconectado', 'desconectado', 'conectado');
    expect(await vigiarWhatsapp(db, wa, avisar, min(0))).toBeNull(); // nunca conectou
    expect(await vigiarWhatsapp(db, wa, avisar, min(1))).toBeNull(); // primeira conexão: sem "voltou"
    expect(await vigiarWhatsapp(db, wa, avisar, min(2))).toBeNull(); // reconectando: normal
    expect(await vigiarWhatsapp(db, wa, avisar, min(4))).toBeNull(); // Evolution fora, só 2 minutos
    expect(await quedaAvisada(db)).toBeNull();
    expect(await vigiarWhatsapp(db, wa, avisar, min(5))).toBe('caiu');
    expect(await vigiarWhatsapp(db, wa, avisar, min(6))).toBeNull(); // não repete
    expect(await quedaAvisada(db)).toMatchObject({ estado: 'desconectado', desde: min(2).toISOString() });
    // O painel dos proprietários mostra; o da atendente, não.
    expect((await painel(db, dono, 'hoje', min(6))).alertas.find((a) => a.tipo === 'whatsapp')).toMatchObject({ para: '/configuracoes?secao=whatsapp' });
    expect((await painel(db, camila, 'hoje', min(6))).alertas.find((a) => a.tipo === 'whatsapp')).toBeUndefined();
    expect(await vigiarWhatsapp(db, wa, avisar, min(7))).toBe('voltou');
    expect(avisos).toEqual(['caiu', 'voltou']);
    expect(await quedaAvisada(db)).toBeNull();
  });

  it('vigia: desconectar pela tela não avisa, nem na queda nem na volta', async () => {
    const avisos: string[] = [];
    const avisar = async (a: string) => avisos.push(a);
    await vigiarWhatsapp(db, comEstado('conectado'), avisar, min(0));
    await marcarDesconexaoProposital(db, min(1));
    await vigiarWhatsapp(db, comEstado('desconectado'), avisar, min(10));
    await vigiarWhatsapp(db, comEstado('conectado'), avisar, min(20));
    expect(avisos).toEqual([]);
  });

  it('a notificação de queda vai só para os proprietários', () => {
    const { para, n } = montarAviso({ tipo: 'whatsapp', aviso: 'caiu' });
    expect(n).toMatchObject({ url: '/configuracoes?secao=whatsapp', fixo: true });
    expect(para({ ...dono, telaInicial: null })).toBe(true);
    expect(para({ ...camila, telaInicial: null })).toBe(false);
  });

  it('"parar" vale a qualquer hora, corta respostas e avisos; "voltar" desfaz', async () => {
    const enviados: string[] = [];
    const wa = { enviarTexto: async (_d: string, t: string) => (enviados.push(t), 'M') };
    const manha = new Date('2026-12-02T13:30:00Z'); // fechado
    expect(pedidoDoContato('  PARAR! ')).toBe('parar');
    expect(pedidoDoContato('Não quero mais receber')).toBe('parar');
    expect(pedidoDoContato('cancelar')).toBeNull();
    expect(pedidoDoContato('quero parar de comer pizza')).toBeNull();

    expect(await responderMensagem(db, wa, texto(LU, 'Parar'), SITE, manha)).toMatchObject({ acao: 'responder', tipo: 'parar', texto: TEXTO_PARAR });
    // Aberto e sem saudação recente: ainda assim, não responde.
    expect(await responderMensagem(db, wa, texto(LU, 'oi, boa noite'), SITE, quartaNoite)).toEqual({ acao: 'ignorar', motivo: 'pediu para não receber mensagens' });
    // O aviso do pedido também não sai, e fica registrado o porquê.
    const k = chave();
    await criarPedidoDoCardapio(db, { chave: k, modo: 'retirada', nome: 'Luciana', telefone: '(35) 99812-4470', endereco: '', pagamento: 'pix', whatsapp: true, itens: [{ quantidade: 1, sabores: [coca] }] }, quartaNoite, rotaDe(1000));
    const id = (await db.selectFrom('pedido').select('id').where('chave_publica', '=', k).executeTakeFirstOrThrow()).id;
    await mudarEtapa(db, camila, id, 'preparo');
    await enviarAvisosPendentes(db, { enviarTexto: wa.enviarTexto, enviarImagem: async () => 'I' }, SITE);
    expect(await db.selectFrom('notificacao').select(['situacao', 'erro']).where('pedido_id', '=', id).executeTakeFirstOrThrow()).toEqual({ situacao: 'desligada', erro: 'O cliente pediu para não receber mensagens' });

    expect(await responderMensagem(db, wa, texto(LU, 'voltar'), SITE, manha)).toMatchObject({ tipo: 'voltar', texto: TEXTO_VOLTAR });
    expect(await responderMensagem(db, wa, texto(LU, 'oi'), SITE, quartaNoite)).toMatchObject({ acao: 'responder', tipo: 'saudacao_pedido' });
    // "Voltar" de quem nunca pediu para parar não gera resposta.
    expect(await responderMensagem(db, wa, texto('5511999990000@s.whatsapp.net', 'voltar'), SITE, quartaNoite)).toMatchObject({ acao: 'ignorar' });
    expect(enviados).toHaveLength(3);
  });

  it('resumo do dia: avisos por situação, respostas, quem parou e as últimas falhas', async () => {
    const wa = { enviarTexto: async () => 'M' };
    const agora = new Date();
    // Dentro do horário (todo dia, o dia inteiro), para a saudação sair agora.
    await definirHorarios(db, dono, { turnos: [{ id: 'dia', nome: 'Dia', inicio: '00:00', fim: '23:59' }], dias: { '0': ['dia'], '1': ['dia'], '2': ['dia'], '3': ['dia'], '4': ['dia'], '5': ['dia'], '6': ['dia'] }, especiais: [] });
    await responderMensagem(db, wa, texto(LU, 'oi'), SITE, agora);
    await responderMensagem(db, wa, texto('5511988887777@s.whatsapp.net', 'sair'), SITE, agora);
    const k = chave();
    await criarPedidoDoCardapio(db, { chave: k, modo: 'retirada', nome: 'Luciana', telefone: '(35) 99812-4470', endereco: '', pagamento: 'pix', whatsapp: true, itens: [{ quantidade: 1, sabores: [coca] }] }, agora, rotaDe(1000));
    const id = (await db.selectFrom('pedido').select('id').where('chave_publica', '=', k).executeTakeFirstOrThrow()).id;
    await mudarEtapa(db, camila, id, 'preparo');
    const falha = async (): Promise<string> => {
      throw new Error('WhatsApp respondeu 500');
    };
    for (let i = 0; i < 3; i++) await enviarAvisosPendentes(db, { enviarTexto: falha, enviarImagem: falha }, SITE);
    const r = await resumoDoWhatsapp(db);
    expect(r.hoje).toEqual({ avisosEnviados: 0, avisosComFalha: 1, avisosNaFila: 0, avisosNaoEnviados: 0, respostas: 1, pediramParaParar: 1 });
    expect(r.bloqueados).toBe(1);
    expect(r.ultimasFalhas).toEqual([expect.objectContaining({ evento: 'confirmado', situacao: 'falhou', erro: 'WhatsApp respondeu 500' })]);
  });
});

it('destino da comanda é independente do preparo e inclui bebida sem duplicar a via local', async () => {
  const bebida = await criarProduto(db, dono, {
    categoriaId: (await db.selectFrom('categoria').select('id').where('nome', '=', 'Bebidas').executeTakeFirstOrThrow()).id,
    nome: 'Água', tipo: 'item', vaiCozinha: false, precos: [{ tamanhoId: null, centavos: 350 }],
  });
  const agua = { quantidade: 2, sabores: [bebida.id], observacao: 'gelada' };
  const p = await criarPedido(db, camila, { canal: 'balcao', destinoComanda: 'caixa', itens: [agua] });
  expect(p.etapa).toBe('pronto');
  const misto = [agua, { quantidade: 1, sabores: [coca] }];
  for (const destinoComanda of ['local', 'nenhum', 'caixa'] as const) {
    const pedido = await criarPedido(db, camila, { canal: 'balcao', destinoComanda, itens: misto });
    expect(pedido.etapa).toBe('preparo');
  }
  const fila = await comandasPendentes(db);
  expect(fila).toHaveLength(2);
  expect(fila[0]?.conteudo.itens).toEqual([{ quantidade: 2, descricao: 'Água', observacao: 'gelada' }]);
  expect(fila[1]?.conteudo.itens).toHaveLength(2);
});
