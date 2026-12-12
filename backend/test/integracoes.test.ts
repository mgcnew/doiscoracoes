import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { criarPedidoDoCardapio, definirHorarios } from '../src/cardapio/cardapio.ts';
import { criarCategoria, criarProduto } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { comandasPendentes, enviarAvisosPendentes, marcarImpressa, whatsappCloud } from '../src/integracoes/eventos.ts';
import { montarCupom, trocoPara, type ConteudoCupom } from '../src/integracoes/cupom.ts';
import { calcularTaxaEntrega, definirRegraDeEntrega, enderecoParaRota, rotaGoogle, taxaPelaDistancia, type CalculaRota } from '../src/integracoes/rota.ts';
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
const REGRA = { baseCentavos: 800, kmBase: 3, porKmCentavos: 150, maxKm: 8, origem: 'Rua do Restaurante, 1' };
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

  it('envio: desligado fica registrado; falha tenta 3 vezes; sucesso guarda o id da mensagem', async () => {
    const a = await pedidoComAceite('retirada');
    await mudarEtapa(db, camila, a, 'preparo');
    await enviarAvisosPendentes(db, null);
    expect(await db.selectFrom('notificacao').select(['situacao', 'erro']).where('pedido_id', '=', a).executeTakeFirstOrThrow()).toMatchObject({ situacao: 'desligada' });

    const b = await pedidoComAceite('retirada');
    await mudarEtapa(db, camila, b, 'preparo');
    const falha = async () => {
      throw new Error('template not approved');
    };
    for (let i = 0; i < 3; i++) await enviarAvisosPendentes(db, falha);
    expect(await db.selectFrom('notificacao').select(['situacao', 'tentativas', 'erro']).where('pedido_id', '=', b).executeTakeFirstOrThrow()).toMatchObject({ situacao: 'falhou', tentativas: 3, erro: 'template not approved' });

    const c = await pedidoComAceite('retirada');
    await mudarEtapa(db, camila, c, 'preparo');
    const enviados: Array<[string, string, string[]]> = [];
    await enviarAvisosPendentes(db, async (tel, modelo, params) => (enviados.push([tel, modelo, params]), 'wamid.1'));
    expect(enviados).toEqual([['35998124470', 'dc_confirmado', [expect.stringMatching(/^\d+$/)]]]);
    expect(await db.selectFrom('notificacao').select(['situacao', 'mensagem_id']).where('pedido_id', '=', c).executeTakeFirstOrThrow()).toEqual({ situacao: 'enviada', mensagem_id: 'wamid.1' });
  });

  it('cliente da API da Meta monta o modelo e lê o id', async () => {
    let corpo: unknown;
    const envia = whatsappCloud('tok', '123', (async (_u: unknown, init?: RequestInit) => {
      corpo = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.X' }] }));
    }) as typeof fetch);
    expect(await envia('35998124470', 'dc_saiu', ['1050'])).toBe('wamid.X');
    expect(corpo).toMatchObject({ to: '5535998124470', template: { name: 'dc_saiu', language: { code: 'pt_BR' } } });
  });
});
