import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { carregarAtor, criarPessoa, criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import type { Ator } from '../src/acesso/permissoes.ts';
import { definirCaixa, definirPagamento, definirSalao, definirServico, parametrosGerais } from '../src/configuracoes/parametros.ts';
import { createDb } from '../src/db/index.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
afterAll(() => db.destroy());

let dono: Ator;
let gerente: Ator;
let original: Awaited<ReturnType<typeof parametrosGerais>>;

beforeEach(async () => {
  await limparBanco(db);
  original = await parametrosGerais(db);
  dono = await carregarAtor(db, (await criarPrimeiroProprietario(db, { nome: 'Valdeci' })).pessoa.id);
  gerente = await carregarAtor(db, (await criarPessoa(db, dono, { nome: 'Lia', cargo: 'Gerente', perfil: 'gerente' })).pessoa.id);
});

// Os parâmetros não são apagados entre os testes: volta o que estava, para não mexer nos outros arquivos.
afterEach(async () => {
  await definirPagamento(db, dono, original.pagamento);
  await definirServico(db, dono, original.servico);
  await definirCaixa(db, dono, original.caixa);
  await definirSalao(db, dono, original.salao);
});

const comDiaADia = (a: Ator): Ator => ({ ...a, permissoes: new Set([...a.permissoes, 'cfg_dia_a_dia']) });

describe('parâmetros das Configurações (CFG-001, D-06)', () => {
  it('taxa de serviço e caixa só os proprietários mudam, mesmo com a permissão do dia a dia', async () => {
    await expect(definirServico(db, comDiaADia(gerente), { percentualCentesimos: 1200, canais: ['salao'] })).rejects.toMatchObject({ code: 'sem_permissao' });
    await expect(definirCaixa(db, comDiaADia(gerente), { limiteDespesaCentavos: 100, categorias: ['Gelo'] })).rejects.toMatchObject({ code: 'sem_permissao' });

    await definirServico(db, dono, { percentualCentesimos: 1200, canais: ['salao', 'balcao', 'salao'] });
    await definirCaixa(db, dono, { limiteDespesaCentavos: 20_000, categorias: ['Gelo', ' Gás ', 'Gelo'] });
    expect(await parametrosGerais(db)).toMatchObject({
      servico: { percentualCentesimos: 1200, canais: ['salao', 'balcao'] },
      caixa: { limiteDespesaCentavos: 20_000, categorias: ['Gelo', 'Gás'] },
    });
  });

  it('salão é do dia a dia; não some mesa com conta aberta', async () => {
    await expect(definirSalao(db, gerente, { mesas: 10, motivosRecusa: ['Sem entregador'] })).rejects.toMatchObject({ code: 'sem_permissao' });
    await definirSalao(db, comDiaADia(gerente), { mesas: 10, motivosRecusa: ['Sem entregador'] });
    expect((await parametrosGerais(db)).salao).toMatchObject({ mesas: 10, motivosRecusa: ['Sem entregador'] });

    await db.insertInto('comanda').values({ mesa: 8, aberta_por: null, fechada_em: null, servico_removido_em: null, servico_removido_por: null }).execute();
    await expect(definirSalao(db, dono, { mesas: 6, motivosRecusa: ['Sem entregador'] })).rejects.toMatchObject({ code: 'mesa_ocupada' });
  });

  it('valores fora do permitido são recusados', async () => {
    await expect(definirServico(db, dono, { percentualCentesimos: 5000, canais: [] })).rejects.toThrow();
    await expect(definirCaixa(db, dono, { limiteDespesaCentavos: 100, categorias: [] })).rejects.toThrow();
    await expect(definirSalao(db, dono, { mesas: 0, motivosRecusa: ['x'] })).rejects.toThrow();
  });

  it('bandeiras de vale só os proprietários; atraso da cozinha é do dia a dia', async () => {
    expect(original.pagamento.bandeirasVale).toEqual(['Alelo', 'Pluxee', 'Ticket', 'VR']);
    await expect(definirPagamento(db, comDiaADia(gerente), { bandeirasVale: ['Alelo'] })).rejects.toMatchObject({ code: 'sem_permissao' });
    await definirPagamento(db, dono, { bandeirasVale: ['Alelo', 'Alelo', 'Ben'] });
    await definirSalao(db, comDiaADia(gerente), { ...original.salao, atrasoCozinhaMinutos: 15 });
    expect(await parametrosGerais(db)).toMatchObject({ pagamento: { bandeirasVale: ['Alelo', 'Ben'] }, salao: { atrasoCozinhaMinutos: 15 } });
  });
});
