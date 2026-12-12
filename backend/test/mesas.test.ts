import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { acompanhar, definirHorarios } from '../src/cardapio/cardapio.ts';
import { criarCategoria, criarProduto } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { atenderChamado, avisosDasMesas, chamarNaMesa, codigosDasMesas, mesaPublica, pedirPelaMesa, trocarCodigo } from '../src/mesas/mesaQr.ts';
import { buscarConta } from '../src/pagamentos/pagamentos.ts';
import { mapaDoSalao, pedirContaDaMesa } from '../src/mesas/salao.ts';
import { criarPedido, mesas, mudarEtapa, recusarPedido } from '../src/pedidos/pedidos.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';
import { definirSalao, parametrosGerais } from '../src/configuracoes/parametros.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

// Quarta, 02/12/2026, 20h em São Paulo: aberto.
const noite = new Date('2026-12-02T23:00:00Z');

let dono: Ator;
let camila: Ator;
let lucas: Ator;
let coca: string;
let suco: string;
let n = 0;
const chave = () => `mesa-${++n}-${Date.now()}-abcdef`;
const codigoDa = async (mesa: number) => (await codigosDasMesas(db, dono)).find((m) => m.mesa === mesa)?.codigo ?? '';

beforeEach(async () => {
  await limparBanco(db);
  await db.deleteFrom('mesa_chamado').execute();
  await db.deleteFrom('mesa_qr').execute();
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Garçonete', perfil: 'atendente' })).pessoa.id);
  lucas = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Lucas', cargo: 'Garçom', perfil: 'atendente' })).pessoa.id);
  const bebidas = await criarCategoria(db, dono, { nome: 'Bebidas' });
  coca = (await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Coca-Cola 2 L', tipo: 'item', precos: [{ tamanhoId: null, centavos: 1400 }] })).id;
  suco = (await criarProduto(db, dono, { categoriaId: bebidas.id, nome: 'Suco', tipo: 'item', precos: [{ tamanhoId: null, centavos: 800 }] })).id;
  await definirHorarios(db, dono, { turnos: [{ id: 'noite', nome: 'Noite', inicio: '18:00', fim: '23:30' }], dias: { '3': ['noite'] }, especiais: [] });
});

describe('QR Code na mesa (MES-001)', () => {
  it('cada mesa tem um código; trocar invalida o antigo; só os proprietários trocam', async () => {
    const codigos = await codigosDasMesas(db, dono);
    expect(codigos).toHaveLength(12);
    expect(new Set(codigos.map((c) => c.codigo)).size).toBe(12);
    const antigo = await codigoDa(3);
    expect((await mesaPublica(db, antigo, noite)).mesa).toBe(3);
    await expect(trocarCodigo(db, camila, 3)).rejects.toMatchObject({ code: 'sem_permissao' });
    const { codigo } = await trocarCodigo(db, dono, 3);
    await expect(mesaPublica(db, antigo, noite)).rejects.toMatchObject({ statusCode: 404 });
    expect((await mesaPublica(db, codigo, noite)).mesa).toBe(3);
  });

  it('o pedido pelo QR espera a equipe: fora da conta até confirmar; confirmado entra na comanda', async () => {
    const codigo = await codigoDa(5);
    const k = chave();
    const r = await pedirPelaMesa(db, codigo, { chave: k, itens: [{ quantidade: 2, sabores: [coca] }] }, noite);
    expect(r).toMatchObject({ etapa: 'aguardando' });
    // Reenviar a mesma chave não repete o pedido.
    expect((await pedirPelaMesa(db, codigo, { chave: k, itens: [{ quantidade: 2, sabores: [coca] }] }, noite)).numero).toBe(r.numero);

    const mesa = await mesaPublica(db, codigo, noite);
    expect(mesa.conta).toMatchObject({ total: 0, aguardando: [{ descricao: 'Coca-Cola 2 L', quantidade: 2, total: 2800 }] });
    const avisos = await avisosDasMesas(db, camila);
    expect(avisos.pedidos).toMatchObject([{ numero: r.numero, mesa: 5, total: 2800 }]);

    const id = avisos.pedidos[0]!.id;
    await mudarEtapa(db, camila, id, 'preparo', {}, noite);
    const depois = await mesaPublica(db, codigo, noite);
    // 10% de serviço da comanda.
    expect(depois.conta).toMatchObject({ produtos: 2800, servico: 280, total: 3080, falta: 3080, aguardando: [] });
    expect((await avisosDasMesas(db, camila)).pedidos).toHaveLength(0);
    // O que o garçom lança na mesma mesa aparece na conta do cliente.
    await criarPedido(db, camila, { canal: 'salao', mesa: 5, itens: [{ quantidade: 1, sabores: [suco] }] }, noite);
    expect((await mesaPublica(db, codigo, noite)).conta).toMatchObject({ produtos: 3600, total: 3960 });
  });

  it('dois aparelhos decidem o mesmo pedido: quem chega depois vê quem já foi', async () => {
    await pedirPelaMesa(db, await codigoDa(6), { chave: chave(), itens: [{ quantidade: 1, sabores: [coca] }] }, noite);
    const id = (await avisosDasMesas(db, camila)).pedidos[0]!.id;
    await mudarEtapa(db, camila, id, 'preparo', {}, noite);
    await expect(mudarEtapa(db, lucas, id, 'preparo', {}, noite)).rejects.toMatchObject({ code: 'ja_decidido', message: expect.stringMatching(/^Camila já confirmou o pedido #\d+$/) });
    await expect(recusarPedido(db, dono, id, 'Ninguém pediu')).rejects.toMatchObject({ code: 'ja_decidido', message: expect.stringMatching(/^Camila já confirmou/) });

    await pedirPelaMesa(db, await codigoDa(6), { chave: chave(), itens: [{ quantidade: 1, sabores: [suco] }] }, noite);
    const outro = (await avisosDasMesas(db, camila)).pedidos[0]!.id;
    await recusarPedido(db, dono, outro, 'Ninguém pediu');
    await expect(mudarEtapa(db, camila, outro, 'preparo', {}, noite)).rejects.toMatchObject({ message: expect.stringMatching(/^Valdeci já recusou o pedido #\d+$/) });
  });

  it('recusado: a mesa aberta só por ele volta a ficar livre e o cliente vê o motivo', async () => {
    const codigo = await codigoDa(2);
    const k = chave();
    await pedirPelaMesa(db, codigo, { chave: k, itens: [{ quantidade: 1, sabores: [suco] }] }, noite);
    expect((await mesas(db)).find((m) => m.mesa === 2)?.comandaId).not.toBeNull();
    const { pedidos } = await avisosDasMesas(db, dono);
    await recusarPedido(db, dono, pedidos[0]!.id, 'Mesa vazia, ninguém pediu');
    expect((await mesas(db)).find((m) => m.mesa === 2)?.comandaId).toBeNull();
    expect(await acompanhar(db, k)).toMatchObject({ etapa: 'recusado', motivoRecusa: 'Mesa vazia, ninguém pediu' });
  });

  it('a mesa com pedido já confirmado continua aberta quando outro do QR é recusado', async () => {
    const codigo = await codigoDa(4);
    await criarPedido(db, camila, { canal: 'salao', mesa: 4, itens: [{ quantidade: 1, sabores: [coca] }] }, noite);
    await pedirPelaMesa(db, codigo, { chave: chave(), itens: [{ quantidade: 1, sabores: [suco] }] }, noite);
    const { pedidos } = await avisosDasMesas(db, dono);
    await recusarPedido(db, dono, pedidos[0]!.id, 'Já tinham pedido ao garçom');
    const m = (await mesas(db)).find((x) => x.mesa === 4);
    expect(m?.comandaId).not.toBeNull();
    expect((await buscarConta(db, { tipo: 'comanda', id: m!.comandaId! })).devido.produtos).toBe(1400);
  });

  it('fechado não aceita pedido; muitos pedidos esperando pedem para aguardar', async () => {
    const codigo = await codigoDa(1);
    await expect(pedirPelaMesa(db, codigo, { chave: chave(), itens: [{ quantidade: 1, sabores: [coca] }] }, new Date('2026-12-02T15:00:00Z'))).rejects.toMatchObject({ code: 'fechado' });
    for (let i = 0; i < 5; i++) await pedirPelaMesa(db, codigo, { chave: chave(), itens: [{ quantidade: 1, sabores: [coca] }] }, noite);
    await expect(pedirPelaMesa(db, codigo, { chave: chave(), itens: [{ quantidade: 1, sabores: [coca] }] }, noite)).rejects.toMatchObject({ code: 'muitos_pedidos' });
  });

  it('chamar o garçom e pedir a conta: um aviso por tipo; o primeiro que vai assume', async () => {
    const codigo = await codigoDa(7);
    await chamarNaMesa(db, codigo, 'garcom');
    await chamarNaMesa(db, codigo, 'garcom');
    expect(await chamarNaMesa(db, codigo, 'conta')).toEqual({ garcom: true, conta: true });
    const { chamados } = await avisosDasMesas(db, camila);
    expect(chamados.map((c) => [c.mesa, c.tipo])).toEqual([
      [7, 'garcom'],
      [7, 'conta'],
    ]);
    const garcom = chamados[0]!.id;
    await atenderChamado(db, camila, garcom);
    await expect(atenderChamado(db, lucas, garcom)).rejects.toMatchObject({ code: 'ja_atendido', message: 'Camila já está indo à mesa 7' });
    expect((await mesaPublica(db, codigo, noite)).chamados).toEqual({ garcom: false, conta: true });
    // Atendido, o cliente pode chamar de novo.
    await chamarNaMesa(db, codigo, 'garcom');
    expect((await avisosDasMesas(db, lucas)).chamados).toHaveLength(2);
  });
});

describe('garçom: mesa pediu a conta (MES-002)', () => {
  it('marca a mesa, manda a pré-conta para a Celark e mostra o total com serviço; pedido novo desfaz a marca', async () => {
    await criarPedido(db, camila, { canal: 'salao', mesa: 4, itens: [{ quantidade: 2, sabores: [coca] }] }, noite);
    let m4 = (await mapaDoSalao(db)).find((m) => m.mesa === 4);
    expect(m4).toMatchObject({ total: 2800, totalComServico: 3080, contaPedida: false });

    await pedirContaDaMesa(db, camila, 4);
    m4 = (await mapaDoSalao(db)).find((m) => m.mesa === 4);
    expect(m4?.contaPedida).toBe(true);
    const pre = await db.selectFrom('impressao').select(['tipo', 'conteudo']).where('tipo', '=', 'pre_conta').executeTakeFirstOrThrow();
    expect(pre.conteudo).toMatchObject({ onde: 'Mesa 4', totais: [{ rotulo: 'Produtos', valor: 2800 }, { rotulo: 'Serviço (10%)', valor: 280 }, { rotulo: 'Total', valor: 3080 }] });

    // A mesa pediu mais uma coisa: não está mais esperando a conta.
    await criarPedido(db, camila, { canal: 'salao', mesa: 4, itens: [{ quantidade: 1, sabores: [suco] }] }, noite);
    expect((await mapaDoSalao(db)).find((m) => m.mesa === 4)?.contaPedida).toBe(false);

    await expect(pedirContaDaMesa(db, camila, 9)).rejects.toThrow(/não tem conta aberta/);
  });

  it('pedida pelo PDV da loja, a pré-conta volta para imprimir lá e não vai para a Celark (INT-005)', async () => {
    await criarPedido(db, camila, { canal: 'salao', mesa: 5, itens: [{ quantidade: 1, sabores: [coca] }] }, noite);
    const antes = (await db.selectFrom('impressao').select('id').where('tipo', '=', 'pre_conta').execute()).length;
    const pre = await pedirContaDaMesa(db, camila, 5, { imprimirAqui: true });
    expect(pre).toMatchObject({ onde: 'Mesa 5', totais: [{ rotulo: 'Produtos', valor: 1400 }, { rotulo: 'Serviço (10%)', valor: 140 }, { rotulo: 'Total', valor: 1540 }] });
    expect((await db.selectFrom('impressao').select('id').where('tipo', '=', 'pre_conta').execute()).length).toBe(antes);
    expect((await mapaDoSalao(db)).find((m) => m.mesa === 5)?.contaPedida).toBe(true);
  });
});

describe('mesa desenhada no mapa (MES-003)', () => {
  it('formato e lugares de cada mesa; o mapa diz quando a mesa abriu e se chamou o garçom', async () => {
    const antes = (await parametrosGerais(db)).salao;
    await definirSalao(db, dono, {
      mesas: 12,
      motivosRecusa: ['Sem entregador'],
      formatos: { '2': { formato: 'redonda', lugares: 2 }, '5': { formato: 'quadrada', lugares: 4 }, '30': { formato: 'retangular', lugares: 8 }, '7': { formato: 'retangular', lugares: 6 } },
    });
    // Só o que foge do padrão (quadrada de 4) e só as mesas do mapa ficam gravados.
    expect((await parametrosGerais(db)).salao.formatos).toEqual({ '2': { formato: 'redonda', lugares: 2 }, '7': { formato: 'retangular', lugares: 6 } });

    await criarPedido(db, camila, { canal: 'salao', mesa: 7, itens: [{ quantidade: 1, sabores: [coca] }] }, noite, null);
    await chamarNaMesa(db, await codigoDa(4), 'garcom');
    const mapa = await mapaDoSalao(db);
    expect(mapa.find((m) => m.mesa === 2)).toMatchObject({ formato: 'redonda', lugares: 2, abertaEm: null, garcom: false });
    expect(mapa.find((m) => m.mesa === 1)).toMatchObject({ formato: 'quadrada', lugares: 4 });
    expect(mapa.find((m) => m.mesa === 7)).toMatchObject({ formato: 'retangular', lugares: 6, abertaEm: expect.any(Date) });
    expect(mapa.find((m) => m.mesa === 4)).toMatchObject({ garcom: true, contaPedida: false });

    await definirSalao(db, dono, { ...antes, formatos: {} });
  });
});
