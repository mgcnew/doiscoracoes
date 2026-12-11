import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { criarCategoria, criarProduto, criarTamanho } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { adesivoDoPedido, ADESIVOS, conquistasDoPedido, dataComemorativa, fidelidadeNaFicha, fidelidadePelasChaves, proximasDatas } from '../src/fidelidade/fidelidade.ts';
import { criarPedido } from '../src/pedidos/pedidos.ts';
import { cadastrarCliente } from '../src/clientes/clientes.ts';
import { sql } from 'kysely';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let camila: Ator;
let grande: string;
const sabores: string[] = [];
let coca: string;
const agora = new Date('2026-12-09T23:00:00Z');
const diasAtras = (n: number) => new Date(agora.getTime() - n * 86_400_000);

beforeEach(async () => {
  await limparBanco(db);
  sabores.length = 0;
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
  const pizzas = await criarCategoria(db, dono, { nome: 'Pizzas' });
  grande = (await criarTamanho(db, dono, { nome: 'Tradicional' })).id;
  for (const nome of ['Calabresa', 'Portuguesa', 'Mussarela', 'Frango', 'Atum', 'Chocolate']) {
    sabores.push((await criarProduto(db, dono, { categoriaId: pizzas.id, nome, tipo: 'pizza', precos: [{ tamanhoId: grande, centavos: 5000 }] })).id);
  }
  coca = (await criarProduto(db, dono, { categoriaId: pizzas.id, nome: 'Coca', tipo: 'item', precos: [{ tamanhoId: null, centavos: 1400 }] })).id;
  // No balcão, o pedido entra na fidelidade do cliente já cadastrado com o telefone (FIN-032).
  await cadastrarCliente(db, camila, { nome: 'Luciana Souza', telefone: '(35) 99812-4470' });
});

/** Pedido do cliente, já concluído na data pedida. */
async function concluido(dias: number | Date, itens: Parameters<typeof criarPedido>[2]['itens'], telefone = '35998124470') {
  const p = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Luciana Souza', clienteTelefone: telefone, itens });
  const em = typeof dias === 'number' ? diasAtras(dias) : dias;
  await db.updateTable('pedido').set({ etapa: 'concluido', criado_em: sql`${em}` as never, chave_publica: `chave-do-pedido-${p.id}` }).where('id', '=', p.id).execute();
  return p;
}

describe('fidelidade colecionável (FID-001)', () => {
  it('selo a partir de R$ 40 em produtos, válido por 1 ano; adesivo surpresa fixo por pedido; troféus', async () => {
    const um = await concluido(400, [{ quantidade: 1, sabores: [sabores[0]!], tamanhoId: grande }]); // selo vencido
    await concluido(30, [{ quantidade: 2, sabores: [coca] }]); // R$ 28: sem selo
    // 4 semanas seguidas, 5 sabores e 5 meio a meio.
    await concluido(21, [{ quantidade: 3, sabores: [sabores[1]!, sabores[2]!], tamanhoId: grande }]);
    await concluido(14, [{ quantidade: 2, sabores: [sabores[3]!, sabores[4]!], tamanhoId: grande }]);
    await concluido(7, [{ quantidade: 1, sabores: [sabores[5]!], tamanhoId: grande }]);
    const ultimo = await concluido(0, [{ quantidade: 1, sabores: [sabores[0]!], tamanhoId: grande }]);

    const f = await fidelidadePelasChaves(db, { chaves: [`chave-do-pedido-${ultimo.id}`] }, agora);
    expect(f.nome).toBe('Luciana');
    if (!('selos' in f)) throw new Error('sem fidelidade');
    expect(f.selos).toBe(4);
    expect(f.adesivos).toHaveLength(5);
    expect(f.adesivos.at(-1)).toMatchObject({ id: adesivoDoPedido(um.id), pedido: um.numero });
    expect(Object.fromEntries(f.trofeus.map((t) => [t.id, t.conquistado]))).toEqual({ 'primeira-fatia': true, explorador: true, 'meio-a-meio': true, fiel: true });
  });

  it('sem a chave de um pedido do cliente, nada aparece; a equipe vê na ficha', async () => {
    const p = await concluido(1, [{ quantidade: 1, sabores: [sabores[0]!], tamanhoId: grande }]);
    expect(await fidelidadePelasChaves(db, { chaves: ['chave-que-nao-existe-1234'] }, agora)).toEqual({ nome: null });
    // FID-003: pedido com o telefone dela que o restaurante ainda não aceitou, ou recusou, não mostra o álbum.
    const intruso = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Outra pessoa', clienteTelefone: '35998124470', itens: [{ quantidade: 1, sabores: [coca] }] });
    for (const etapa of ['aguardando', 'recusado', 'cancelado'] as const) {
      await db.updateTable('pedido').set({ etapa, chave_publica: 'chave-de-quem-digitou-o-telefone' }).where('id', '=', intruso.id).execute();
      expect(await fidelidadePelasChaves(db, { chaves: ['chave-de-quem-digitou-o-telefone'] }, agora)).toEqual({ nome: null });
    }
    const ficha = await fidelidadeNaFicha(db, camila, (await db.selectFrom('pedido').select('cliente_id').where('id', '=', p.id).executeTakeFirstOrThrow()).cliente_id!);
    expect(ficha.selos).toBe(1);
    expect(ficha.trofeus.find((t) => t.id === 'explorador')).toMatchObject({ progresso: 1, meta: 5, conquistado: false });
  });

  it('datas comemorativas: semana da data, Carnaval de sábado a terça, a mais perto quando se cruzam (FID-002)', () => {
    const dia = (t: string) => Date.parse(`${t}T00:00:00Z`) / 86_400_000;
    expect(ADESIVOS).toHaveLength(24);
    expect(dataComemorativa(dia('2026-12-21'))).toEqual({ id: 'natal', ano: 2026 });
    expect(dataComemorativa(dia('2026-12-27'))).toEqual({ id: 'natal', ano: 2026 });
    expect(dataComemorativa(dia('2026-12-28'))).toEqual({ id: 'reveillon', ano: 2026 });
    expect(dataComemorativa(dia('2027-01-03'))).toEqual({ id: 'reveillon', ano: 2026 });
    expect(dataComemorativa(dia('2026-02-14'))).toEqual({ id: 'carnaval', ano: 2026 });
    expect(dataComemorativa(dia('2026-02-18'))).toBeNull(); // Quarta de cinzas
    expect(dataComemorativa(dia('2026-04-05'))).toEqual({ id: 'pascoa', ano: 2026 });
    expect(dataComemorativa(dia('2026-05-04'))).toEqual({ id: 'maes', ano: 2026 }); // 10/05 é o 2º domingo
    expect(dataComemorativa(dia('2026-12-15'))).toBeNull();
    // 2028: o Natal cai numa segunda e o Réveillon no domingo da mesma semana.
    expect(dataComemorativa(dia('2028-12-27'))).toEqual({ id: 'natal', ano: 2028 });
    expect(dataComemorativa(dia('2028-12-29'))).toEqual({ id: 'reveillon', ano: 2028 });
    const datas = Object.fromEntries(proximasDatas(agora).map((d) => [d.id, `${d.de} ${d.ate}`]));
    expect(datas.natal).toBe('2026-12-21 2026-12-27');
    expect(datas.carnaval).toBe('2027-02-06 2027-02-09');
  });

  it('o primeiro pedido com selo na semana da data ganha o adesivo dela; os seguintes, um comum', async () => {
    const primeiro = await concluido(new Date('2026-12-22T22:00:00Z'), [{ quantidade: 1, sabores: [sabores[0]!], tamanhoId: grande }]);
    const segundo = await concluido(new Date('2026-12-24T22:00:00Z'), [{ quantidade: 1, sabores: [sabores[1]!], tamanhoId: grande }]);
    const f = await fidelidadePelasChaves(db, { chaves: [`chave-do-pedido-${segundo.id}`] }, new Date('2026-12-26T12:00:00Z'));
    if (!('selos' in f)) throw new Error('sem fidelidade');
    expect(f.adesivos).toEqual([
      { id: adesivoDoPedido(segundo.id), pedido: segundo.numero, em: '2026-12-24T22:00:00.000Z' },
      { id: 'natal', ano: 2026, pedido: primeiro.numero, em: '2026-12-22T22:00:00.000Z' },
    ]);
  });

  it('o adesivo vale desde que o pedido é feito; recusado, cancelado ou abaixo de R$ 40 perde (FID-004)', async () => {
    const antigo = await concluido(10, [{ quantidade: 1, sabores: [sabores[0]!], tamanhoId: grande }]);
    const novo = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Luciana Souza', clienteTelefone: '35998124470', itens: [{ quantidade: 1, sabores: [sabores[1]!], tamanhoId: grande }] });
    const linha = await db.selectFrom('pedido').select(['numero', 'etapa', 'cliente_id', 'criado_em']).where('id', '=', novo.id).executeTakeFirstOrThrow();
    const ficha = () => fidelidadeNaFicha(db, camila, linha.cliente_id!);

    // Esperando confirmação já conta, e a tela do pedido recebe o adesivo dele.
    await db.updateTable('pedido').set({ etapa: 'aguardando' }).where('id', '=', novo.id).execute();
    expect((await ficha()).adesivos.map((a) => a.pedido)).toEqual([linha.numero, antigo.numero]);
    expect(await conquistasDoPedido(db, { ...linha, etapa: 'aguardando' })).toEqual({ adesivo: { id: adesivoDoPedido(novo.id) }, trofeus: [] });
    // O primeiro pedido do cliente rende o troféu Primeira fatia.
    const primeiro = await db.selectFrom('pedido').select(['numero', 'etapa', 'cliente_id', 'criado_em']).where('id', '=', antigo.id).executeTakeFirstOrThrow();
    expect((await conquistasDoPedido(db, primeiro))?.trofeus).toEqual(['primeira-fatia']);

    for (const etapa of ['recusado', 'cancelado'] as const) {
      await db.updateTable('pedido').set({ etapa }).where('id', '=', novo.id).execute();
      expect((await ficha()).adesivos.map((a) => a.pedido)).toEqual([antigo.numero]);
      expect(await conquistasDoPedido(db, { ...linha, etapa })).toEqual({ adesivo: null, trofeus: [] });
    }

    // Itens cancelados que deixam o pedido abaixo de R$ 40 também tiram o adesivo.
    await db.updateTable('pedido').set({ etapa: 'preparo' }).where('id', '=', novo.id).execute();
    await db.updateTable('pedido_item').set({ quantidade_cancelada: 1 }).where('pedido_id', '=', novo.id).execute();
    expect(await conquistasDoPedido(db, { ...linha, etapa: 'preparo' })).toEqual({ adesivo: null, trofeus: [] });

    // Pedido sem cliente (mesa sem telefone): nada a mostrar.
    expect(await conquistasDoPedido(db, { ...linha, cliente_id: null })).toBeNull();
  });
});
