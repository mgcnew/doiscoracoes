import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { criarCategoria, criarProduto, criarTamanho } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { adesivoDoPedido, fidelidadeNaFicha, fidelidadePelasChaves } from '../src/fidelidade/fidelidade.ts';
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
async function concluido(dias: number, itens: Parameters<typeof criarPedido>[2]['itens'], telefone = '35998124470') {
  const p = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Luciana Souza', clienteTelefone: telefone, itens });
  await db.updateTable('pedido').set({ etapa: 'concluido', criado_em: sql`${diasAtras(dias)}` as never, chave_publica: `chave-do-pedido-${p.id}` }).where('id', '=', p.id).execute();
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
    const ficha = await fidelidadeNaFicha(db, camila, (await db.selectFrom('pedido').select('cliente_id').where('id', '=', p.id).executeTakeFirstOrThrow()).cliente_id!);
    expect(ficha.selos).toBe(1);
    expect(ficha.trofeus.find((t) => t.id === 'explorador')).toMatchObject({ progresso: 1, meta: 5, conquistado: false });
  });
});
