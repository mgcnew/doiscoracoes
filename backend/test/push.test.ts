import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { criarPedidoDoCardapio, definirHorarios } from '../src/cardapio/cardapio.ts';
import { criarCategoria, criarProduto, criarTamanho } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { definirEnviadorPush, enviarAvisoEquipe, enviarTeste, inscrever, montarAviso } from '../src/integracoes/push.ts';
import { criarPedido, mudarEtapa } from '../src/pedidos/pedidos.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());
afterEach(() => definirEnviadorPush(undefined));

// Quarta, 02/12/2026, 20h em São Paulo: aberto.
const noite = new Date('2026-12-02T23:00:00Z');

let dono: Ator;
let paulo: Ator;
let camila: Ator;
let rafael: Ator;
let calabresa: string;
let grande: string;
let enviados: Array<{ endpoint: string; titulo: string }>;
const aparelho = (nome: string) => ({ endpoint: `https://push.exemplo/${nome}`, keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA', auth: 'tBHItJI5svbpez7KI4CCXg' } });

beforeEach(async () => {
  await limparBanco(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  paulo = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Paulo', cargo: 'Garçom', perfil: 'atendente' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente', telaInicial: 'pedidos' })).pessoa.id);
  rafael = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Rafael', cargo: 'Caixa', perfil: 'caixa' })).pessoa.id);
  const pizzas = await criarCategoria(db, dono, { nome: 'Pizzas' });
  grande = (await criarTamanho(db, dono, { nome: 'Grande' })).id;
  calabresa = (await criarProduto(db, dono, { categoriaId: pizzas.id, nome: 'Calabresa', tipo: 'pizza', precos: [{ tamanhoId: grande, centavos: 6490 }] })).id;
  await definirHorarios(db, dono, { turnos: [{ id: 'noite', nome: 'Noite', inicio: '18:00', fim: '23:30' }], dias: { '3': ['noite'] }, especiais: [] });
  await db.updateTable('parametro').set({ valor: 'false' }).where('chave', '=', 'cardapio_confirmacao_automatica').execute();
  enviados = [];
  definirEnviadorPush(async (i, conteudo) => {
    enviados.push({ endpoint: i.endpoint, titulo: (JSON.parse(conteudo) as { titulo: string }).titulo });
  });
  for (const [ator, nome] of [[paulo, 'paulo'], [camila, 'camila'], [rafael, 'rafael']] as const) await inscrever(db, ator, aparelho(nome));
});

const quem = () => enviados.map((e) => e.endpoint.split('/').pop()).sort();

describe('notificações do celular (AVI-001 g)', () => {
  it('pedido novo do cardápio: quem confirma pedidos, não o garçom de salão', async () => {
    await criarPedidoDoCardapio(db, { chave: `push-${Date.now()}-abcdef`, modo: 'retirada', nome: 'Luciana', telefone: '(35) 99812-4470', pagamento: 'pix', itens: [{ quantidade: 1, sabores: [calabresa], tamanhoId: grande }] }, noite);
    await new Promise((r) => setTimeout(r, 300));
    expect(quem()).toEqual(['camila', 'rafael']);
    expect(enviados[0]!.titulo).toMatch(/^Pedido novo #\d+ pelo cardápio$/);
  });

  it('pronto na mesa: só o garçom que lançou; no balcão, o caixa', async () => {
    const mesa = await criarPedido(db, paulo, { canal: 'salao', mesa: 4, itens: [{ quantidade: 1, sabores: [calabresa], tamanhoId: grande }] }, noite);
    await mudarEtapa(db, dono, mesa.id, 'pronto', {}, noite);
    await new Promise((r) => setTimeout(r, 300));
    expect(quem()).toEqual(['paulo']);
    expect(enviados[0]!.titulo).toBe(`Mesa 4: pedido #${mesa.numero} pronto`);

    enviados = [];
    const balcao = await criarPedido(db, camila, { canal: 'balcao', itens: [{ quantidade: 1, sabores: [calabresa], tamanhoId: grande }] }, noite);
    await mudarEtapa(db, dono, balcao.id, 'pronto', {}, noite);
    await new Promise((r) => setTimeout(r, 300));
    expect(quem()).toEqual(['rafael']);
  });

  it('mesa pediu a conta vai para o caixa; aparelho que saiu (410) é apagado; teste só para si', async () => {
    let falhar = true;
    definirEnviadorPush(async (i, conteudo) => {
      if (falhar && i.endpoint.endsWith('/rafael')) throw Object.assign(new Error('Gone'), { statusCode: 410 });
      enviados.push({ endpoint: i.endpoint, titulo: (JSON.parse(conteudo) as { titulo: string }).titulo });
    });
    expect(await enviarAvisoEquipe(db, { tipo: 'conta', mesa: 9, total: 23353, pedido: 1049 })).toBe(0);
    expect(await db.selectFrom('push_inscricao').select('endpoint').where('pessoa_id', '=', rafael.id).execute()).toHaveLength(0);
    falhar = false;
    expect(await enviarTeste(db, camila)).toBe(1);
    expect(quem()).toEqual(['camila']);
  });

  it('sem as chaves VAPID, nada é enviado', async () => {
    definirEnviadorPush(null);
    expect(await enviarAvisoEquipe(db, { tipo: 'chamado', mesa: 3, chamado: 'garcom' })).toBe(0);
  });
});

describe('cada tipo de aviso com o seu som e vibração (AVI-003)', () => {
  it('pedido novo, conta, garçom e pronto saem marcados', () => {
    expect(montarAviso({ tipo: 'pedido_novo', numero: 1, onde: 'Delivery', cliente: null }).n.som).toBe('pedido');
    expect(montarAviso({ tipo: 'pedido_qr', mesa: 5, numero: 2 }).n.som).toBe('pedido');
    expect(montarAviso({ tipo: 'conta', mesa: 5, total: 7690, pedido: 3 }).n.som).toBe('conta');
    expect(montarAviso({ tipo: 'chamado', mesa: 5, chamado: 'conta' }).n.som).toBe('conta');
    expect(montarAviso({ tipo: 'chamado', mesa: 5, chamado: 'garcom' }).n.som).toBe('garcom');
    expect(montarAviso({ tipo: 'pronto', numero: 4, canal: 'balcao', mesa: null, criadoPor: null, itens: 'Pizza' }).n.som).toBe('pronto');
  });
});
