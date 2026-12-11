import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { alterarProduto, criarCategoria, criarProduto, definirPrecos } from '../src/catalogo/catalogo.ts';
import { createDb } from '../src/db/index.ts';
import { cancelarPedido, criarPedido } from '../src/pedidos/pedidos.ts';
import { listarLogs, POR_PAGINA } from '../src/relatorios/logs.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';
import { sql } from 'kysely';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let camila: Ator;
let produto: string;
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const periodo = { de: hoje, ate: hoje };

beforeEach(async () => {
  await limparBanco(db);
  // Só no banco de teste: a trava da auditoria (invariante 9) é desligada para limpar e religada.
  await sql`alter table auditoria disable trigger user`.execute(db);
  await sql`delete from auditoria`.execute(db);
  await sql`alter table auditoria enable trigger user`.execute(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  camila = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' })).pessoa.id);
  const cat = await criarCategoria(db, dono, { nome: 'Pizzas' });
  produto = (await criarProduto(db, dono, { categoriaId: cat.id, nome: 'Calabresa', tipo: 'item', precos: [{ tamanhoId: null, centavos: 3800 }] })).id;
});

describe('logs (LOG-001)', () => {
  it('só os proprietários veem; cada alteração em português, com quem fez, o alvo e o que mudou', async () => {
    await definirPrecos(db, dono, produto, [{ tamanhoId: null, centavos: 4000 }]);
    await alterarProduto(db, dono, produto, { descricao: 'Calabresa e cebola' });
    const p = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Jorge', itens: [{ quantidade: 1, sabores: [produto] }] });
    await cancelarPedido(db, dono, p.id, 'cliente desistiu');

    await expect(listarLogs(db, camila, periodo)).rejects.toMatchObject({ code: 'sem_permissao' });
    const r = await listarLogs(db, dono, periodo);
    expect(r.registros[0]).toMatchObject({ autor: 'Valdeci', acao: 'pedido.cancelar', texto: 'cancelou o pedido', alvo: `#${p.numero}`, motivo: 'cliente desistiu', assunto: 'pedidos' });
    const alterou = r.registros.find((x) => x.acao === 'produto.alterar');
    expect(alterou).toMatchObject({ texto: 'alterou o produto', alvo: 'Calabresa' });
    expect(alterou?.mudancas).toEqual([{ campo: 'descricao', antes: null, depois: 'Calabresa e cebola' }]);
    expect(r.registros.find((x) => x.acao === 'pedido.criar')).toMatchObject({ autor: 'Camila', alvo: `#${p.numero}` });
    expect(r.pessoas.map((x) => x.nome)).toEqual(['Camila', 'Valdeci']);
  });

  it('filtros: pessoa, assunto, busca pelo número ou nome, só com motivo; entradas no sistema só quando pedidas', async () => {
    const p = await criarPedido(db, camila, { canal: 'balcao', clienteNome: 'Jorge', itens: [{ quantidade: 1, sabores: [produto] }] });
    await cancelarPedido(db, dono, p.id, 'cliente desistiu');
    await db.insertInto('auditoria').values({ autor_id: camila.id, acao: 'acesso.entrar', entidade: 'pessoa', entidade_id: camila.id }).execute();

    const acoes = async (f: Record<string, unknown>) => (await listarLogs(db, dono, { ...periodo, ...f })).registros.map((x) => x.acao);
    expect(await acoes({})).not.toContain('acesso.entrar');
    expect(await acoes({ assunto: 'entradas' })).toEqual(['acesso.entrar']);
    expect(await acoes({ pessoa: camila.id })).toEqual(['pedido.criar']);
    expect(await acoes({ assunto: 'produtos' })).toEqual(['produto.criar', 'categoria.criar']);
    expect(await acoes({ busca: String(p.numero) })).toEqual(['pedido.cancelar', 'pedido.criar']);
    expect(await acoes({ busca: 'calab' })).toContain('produto.criar');
    expect(await acoes({ comMotivo: 'true' })).toEqual(['pedido.cancelar']);
    expect(await acoes({ comMotivo: 'false', assunto: 'pedidos' })).toEqual(['pedido.cancelar', 'pedido.criar']);
  });

  it('50 por página, com o total; o código de acesso nunca aparece', async () => {
    for (let i = 0; i < POR_PAGINA + 5; i++) await db.insertInto('auditoria').values({ autor_id: dono.id, acao: 'parametro.horarios', entidade: 'parametro', entidade_id: 'horarios', depois: JSON.stringify({ n: i, pin_hash: 'segredo' }) }).execute();
    const um = await listarLogs(db, dono, { ...periodo, assunto: 'configuracoes' });
    expect(um).toMatchObject({ total: POR_PAGINA + 5, pagina: 1 });
    expect(um.registros).toHaveLength(POR_PAGINA);
    expect(um.registros[0]).toMatchObject({ texto: 'mudou os horários', depois: { pin_hash: '***' } });
    const dois = await listarLogs(db, dono, { ...periodo, assunto: 'configuracoes', pagina: 2 });
    expect(dois.registros).toHaveLength(5);
  });
});
