import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  alterarPessoa,
  carregarAtor,
  criarPessoa,
  criarPrimeiroProprietario,
  desativarPessoa,
  listarPessoas,
  reativarPessoa,
} from '../src/acesso/pessoas.ts';
import { pode, type Ator } from '../src/acesso/permissoes.ts';
import { createDb } from '../src/db/index.ts';
import { limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());

/** Cadastra e devolve só a pessoa; o PIN inicial é testado em acesso.test.ts. */
async function cadastrar(ator: Ator, dados: Parameters<typeof criarPessoa>[2]) {
  return (await criarPessoa(db, ator, dados)).pessoa;
}

afterAll(() => db.destroy());

let valdeci: Ator;

beforeEach(async () => {
  await limparBanco(db);
  const { pessoa } = await criarPrimeiroProprietario(db, { nome: 'Valdeci' });
  valdeci = await carregarAtor(db, pessoa.id);
});

describe('instalação', () => {
  it('a primeira conta tem acesso total, e não dá para criar outra "primeira"', async () => {
    expect(valdeci.perfil).toBe('proprietario');
    await expect(criarPrimeiroProprietario(db, { nome: 'Outro' })).rejects.toMatchObject({ code: 'ja_instalado' });
  });
});

describe('cadastro da equipe (EST-06, D-06)', () => {
  it('Vanessa: cargo exibido gerente, acesso total de proprietária', async () => {
    const vanessa = await cadastrar(valdeci, { nome: 'Vanessa', cargo: 'Gerente', perfil: 'proprietario' });
    expect(vanessa).toMatchObject({ cargo: 'Gerente', perfil: 'proprietario', acessoTotal: true });
    const ator = await carregarAtor(db, vanessa.id);
    expect(pode(ator, 'gerir_equipe')).toBe(true);
    expect(pode(ator, 'cfg_sensivel')).toBe(true);
  });

  it('cada perfil começa com o padrão da tela de Permissões', async () => {
    const caixa = await cadastrar(valdeci, { nome: 'Rafael Lima', cargo: 'Operador de caixa', perfil: 'caixa' });
    expect(caixa.permissoes).toEqual(['ped_criar', 'ped_cancel', 'cx_proprio', 'cx_despesa', 'en_dev', 'en_acerto', 'pr_disp']);
    const entregador = await cadastrar(valdeci, { nome: 'Marcos Vieira', cargo: 'Entregador', perfil: 'entregador' });
    // EST-10: o entregador trabalha na rua.
    expect(entregador.permissoes).toEqual(['acesso_externo']);
  });

  it('gerente com acesso limitado (C-09) não vê financeiro até receber a permissão', async () => {
    const g = await cadastrar(valdeci, { nome: 'Futuro gerente', cargo: 'Gerente', perfil: 'gerente' });
    expect(pode(await carregarAtor(db, g.id), 'fin_ver')).toBe(false);
    await alterarPessoa(db, valdeci, g.id, { permissoes: [...g.permissoes, 'fin_ver'] });
    expect(pode(await carregarAtor(db, g.id), 'fin_ver')).toBe(true);
  });

  it('só quem tem acesso total cadastra ou altera; nem o gerente com todas as permissões', async () => {
    const g = await cadastrar(valdeci, {
      nome: 'Gerente',
      cargo: 'Gerente',
      perfil: 'gerente',
      permissoes: ['ped_criar', 'ped_cancel', 'ped_desc', 'cx_proprio', 'cx_despesa', 'cx_outros', 'en_dev', 'en_acerto', 'cl_restr', 'pr_disp', 'pr_preco', 'fin_ver'],
    });
    const gerente = await carregarAtor(db, g.id);
    expect(pode(gerente, 'gerir_equipe')).toBe(false);
    await expect(cadastrar(gerente, { nome: 'X', cargo: 'Atendente', perfil: 'atendente' })).rejects.toMatchObject({
      code: 'sem_permissao',
      statusCode: 403,
    });
    await expect(alterarPessoa(db, gerente, g.id, { perfil: 'proprietario' })).rejects.toMatchObject({ code: 'sem_permissao' });
  });

  it('dados inválidos são recusados antes de gravar', async () => {
    await expect(cadastrar(valdeci, { nome: '  ', cargo: 'Atendente', perfil: 'atendente' })).rejects.toThrow();
    await expect(cadastrar(valdeci, { nome: 'A', cargo: 'A', perfil: 'atendente', permissoes: ['inventada' as never] })).rejects.toThrow();
    expect(await listarPessoas(db)).toHaveLength(1);
  });
});

describe('perfil-base e permissões individuais (C-06, D-05)', () => {
  it('atendente escolhe a tela inicial entre Mesas e Pedidos; outros perfis não', async () => {
    const at = await cadastrar(valdeci, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' });
    expect(at.telaInicial).toBe('mesas');
    expect((await alterarPessoa(db, valdeci, at.id, { telaInicial: 'pedidos' })).telaInicial).toBe('pedidos');
    await expect(
      criarPessoa(db, valdeci, { nome: 'R', cargo: 'Caixa', perfil: 'caixa', telaInicial: 'mesas' }),
    ).rejects.toMatchObject({ code: 'tela_inicial_invalida' });
  });

  it('cozinha usa o perfil de atendente com a permissão de preparo, sem preços nem descontos', async () => {
    const coz = await cadastrar(valdeci, {
      nome: 'Aparecida Souza',
      cargo: 'Cozinha',
      perfil: 'atendente',
      permissoes: ['coz_preparo'],
    });
    const ator = await carregarAtor(db, coz.id);
    expect(pode(ator, 'coz_preparo')).toBe(true);
    expect(pode(ator, 'pr_preco')).toBe(false);
    expect(pode(ator, 'ped_desc')).toBe(false);
  });

  it('o operador de caixa sempre mantém o próprio turno', async () => {
    const c = await cadastrar(valdeci, { nome: 'Juliana', cargo: 'Operador de caixa', perfil: 'caixa', permissoes: [] });
    expect(c.permissoes).toEqual(['cx_proprio']);
  });

  it('trocar o perfil recomeça pelo padrão do novo perfil', async () => {
    const p = await cadastrar(valdeci, { nome: 'Paulo', cargo: 'Garçom', perfil: 'atendente' });
    const caixa = await alterarPessoa(db, valdeci, p.id, { perfil: 'caixa', cargo: 'Operador de caixa' });
    expect(caixa).toMatchObject({ perfil: 'caixa', telaInicial: null });
    expect(caixa.permissoes).toContain('cx_despesa');
  });
});

describe('última conta com acesso total (EST-06, critério 30)', () => {
  it('não deixa desativar nem rebaixar a única conta com acesso total', async () => {
    await expect(desativarPessoa(db, valdeci, valdeci.id, 'teste')).rejects.toMatchObject({ code: 'ultima_conta_acesso_total' });
    await expect(alterarPessoa(db, valdeci, valdeci.id, { perfil: 'gerente' })).rejects.toMatchObject({
      code: 'ultima_conta_acesso_total',
    });
  });

  it('com duas contas, uma pode sair; a que sobra fica protegida', async () => {
    const v = await cadastrar(valdeci, { nome: 'Vanessa', cargo: 'Gerente', perfil: 'proprietario' });
    const vanessa = await carregarAtor(db, v.id);
    await desativarPessoa(db, vanessa, valdeci.id, 'teste');
    await expect(alterarPessoa(db, vanessa, v.id, { perfil: 'caixa' })).rejects.toMatchObject({ code: 'ultima_conta_acesso_total' });
  });

  it('duas pessoas rebaixando as duas contas ao mesmo tempo: só uma consegue', async () => {
    const v = await cadastrar(valdeci, { nome: 'Vanessa', cargo: 'Gerente', perfil: 'proprietario' });
    const vanessa = await carregarAtor(db, v.id);
    const resultados = await Promise.allSettled([
      alterarPessoa(db, valdeci, valdeci.id, { perfil: 'gerente' }),
      alterarPessoa(db, vanessa, v.id, { perfil: 'gerente' }),
    ]);
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const restantes = (await listarPessoas(db)).filter((p) => p.acessoTotal && p.ativo);
    expect(restantes).toHaveLength(1);
  });

  it('pessoa desativada não age, e reativar devolve o acesso', async () => {
    const at = await cadastrar(valdeci, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' });
    await desativarPessoa(db, valdeci, at.id, 'saiu da equipe');
    await expect(carregarAtor(db, at.id)).rejects.toMatchObject({ code: 'sem_permissao' });
    await reativarPessoa(db, valdeci, at.id);
    expect((await carregarAtor(db, at.id)).perfil).toBe('atendente');
  });
});

describe('nome de entrada único (EST-11)', () => {
  it('nome ou apelido de quem já entra no sistema não se repete, sem diferença de acento e maiúscula', async () => {
    const ana = await cadastrar(valdeci, { nome: 'Ana Paula', apelido: 'Aninha', cargo: 'Garçom', perfil: 'atendente' });
    await expect(cadastrar(valdeci, { nome: 'ANA PAULA', cargo: 'Caixa', perfil: 'caixa' })).rejects.toMatchObject({ code: 'nome_de_entrada_repetido' });
    await expect(cadastrar(valdeci, { nome: 'Ana Souza', apelido: 'aninha', cargo: 'Caixa', perfil: 'caixa' })).rejects.toMatchObject({ code: 'nome_de_entrada_repetido' });
    const souza = await cadastrar(valdeci, { nome: 'Ana Souza', cargo: 'Caixa', perfil: 'caixa' });
    await expect(alterarPessoa(db, valdeci, souza.id, { apelido: 'Aninha' })).rejects.toMatchObject({ code: 'nome_de_entrada_repetido' });
    // A própria pessoa pode ter apelido igual ao nome, e quem saiu libera o nome.
    expect(await alterarPessoa(db, valdeci, ana.id, { apelido: 'Ana Paula' })).toMatchObject({ apelido: 'Ana Paula' });
    await desativarPessoa(db, valdeci, ana.id, 'Saiu');
    const outra = await cadastrar(valdeci, { nome: 'Ana Paula', cargo: 'Garçom', perfil: 'atendente' });
    await expect(reativarPessoa(db, valdeci, ana.id)).rejects.toMatchObject({ code: 'nome_de_entrada_repetido' });
    expect(outra.nome).toBe('Ana Paula');
  });
});

describe('auditoria das mudanças', () => {
  it('registra autor, motivo, antes e depois', async () => {
    const at = await cadastrar(valdeci, { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' });
    await desativarPessoa(db, valdeci, at.id, 'saiu da equipe');
    const reg = await db
      .selectFrom('auditoria')
      .selectAll()
      .where('entidade_id', '=', at.id)
      .where('acao', '=', 'pessoa.desativar')
      .executeTakeFirstOrThrow();
    expect(reg).toMatchObject({ autor_id: valdeci.id, motivo: 'saiu da equipe' });
    expect(reg.antes).toMatchObject({ ativo: true });
    expect(reg.depois).toMatchObject({ ativo: false });
  });
});
