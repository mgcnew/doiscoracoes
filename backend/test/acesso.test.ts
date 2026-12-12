import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import { entrar } from '../src/acesso/sessao.ts';
import { gerarPin, pinFraco } from '../src/acesso/pin.ts';
import { createDb } from '../src/db/index.ts';
import { acessoTeste, limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
const app = buildApp({ db, acesso: acessoTeste });

afterAll(async () => {
  await app.close();
  await db.destroy();
});

let valdeciId: string;
let pinValdeci: string;

beforeEach(async () => {
  await limparBanco(db);
  const { pessoa, pinInicial } = await criarPrimeiroProprietario(db, { nome: 'Valdeci' });
  valdeciId = pessoa.id;
  pinValdeci = pinInicial;
});

const post = (url: string, payload: unknown, token?: string) =>
  app.inject({ method: 'POST', url, payload: payload as object, headers: token ? { authorization: `Bearer ${token}` } : {} });
const get = (url: string, token?: string) =>
  app.inject({ method: 'GET', url, headers: token ? { authorization: `Bearer ${token}` } : {} });

/** Entra e troca o PIN provisório, como no primeiro acesso de verdade. */
async function entrarDeVez(pessoaId: string, provisorio: string, definitivo = '2580'): Promise<string> {
  const { token } = (await post('/acesso/entrar', { pessoaId, pin: provisorio })).json();
  expect((await post('/acesso/trocar-pin', { pinAtual: provisorio, pinNovo: definitivo }, token)).statusCode).toBe(204);
  return token;
}

describe('PIN gerado (D-11)', () => {
  it('tem 4 números e nunca é fácil de adivinhar', () => {
    for (let i = 0; i < 500; i++) {
      const pin = gerarPin();
      expect(pin).toMatch(/^\d{4}$/);
      expect(pinFraco(pin)).toBe(false);
    }
    expect(['0000', '7777', '1234', '6789', '4321', '0123'].every(pinFraco)).toBe(true);
    expect(pinFraco('1357')).toBe(false);
  });

  it('o banco guarda só o hash', async () => {
    const { pin_hash } = await db.selectFrom('pessoa').select('pin_hash').where('id', '=', valdeciId).executeTakeFirstOrThrow();
    expect(pin_hash).toMatch(/^scrypt\$/);
    expect(pin_hash).not.toContain(pinValdeci);
  });
});

describe('entrar', () => {
  it('a tela de entrada não recebe a lista de nomes (EST-11)', async () => {
    expect((await get('/acesso/tela')).json()).toEqual({ foraDaRede: false, semCadastro: false });
    expect((await get('/acesso/pessoas')).statusCode).toBe(404);
  });

  it('nome inexistente e código errado dão a mesma resposta', async () => {
    const errado = pinValdeci === '1357' ? '2468' : '1357';
    for (const body of [
      { nome: 'valdeci', pin: errado },
      { nome: 'Fulano', pin: pinValdeci },
    ]) {
      const res = await post('/acesso/entrar', body);
      expect(res.statusCode).toBe(401);
      expect(res.json().erro.codigo).toBe('codigo_errado');
    }
    expect((await post('/acesso/entrar', { nome: ' VALDECI ', pin: pinValdeci })).statusCode).toBe(200);
  });

  it('código errado, pessoa inexistente ou id inválido dão a mesma resposta', async () => {
    const errado = pinValdeci === '1357' ? '2468' : '1357';
    for (const body of [
      { pessoaId: valdeciId, pin: errado },
      { pessoaId: '00000000-0000-4000-8000-000000000000', pin: errado },
      { pessoaId: 'x', pin: 'abc' },
    ]) {
      const res = await post('/acesso/entrar', body);
      expect(res.statusCode).toBe(401);
      expect(res.json().erro.codigo).toBe('codigo_errado');
    }
  });

  it('no primeiro acesso, só dá para trocar o PIN, ver quem sou e sair', async () => {
    const res = await post('/acesso/entrar', { pessoaId: valdeciId, pin: pinValdeci });
    expect(res.statusCode).toBe(200);
    const { token, trocaPinObrigatoria } = res.json();
    expect(trocaPinObrigatoria).toBe(true);
    expect((await get('/pessoas', token)).json().erro.codigo).toBe('troca_pin_obrigatoria');
    expect((await get('/acesso/eu', token)).json()).toMatchObject({ trocaPinObrigatoria: true, pessoa: { nome: 'Valdeci' } });

    expect((await post('/acesso/trocar-pin', { pinAtual: pinValdeci, pinNovo: '1234' }, token)).json().erro.codigo).toBe('pin_fraco');
    expect((await post('/acesso/trocar-pin', { pinAtual: pinValdeci, pinNovo: pinValdeci }, token)).json().erro.codigo).toBe('pin_repetido');
    expect((await post('/acesso/trocar-pin', { pinAtual: pinValdeci, pinNovo: '2580' }, token)).statusCode).toBe(204);

    expect((await get('/pessoas', token)).statusCode).toBe(200);
    expect((await post('/acesso/entrar', { pessoaId: valdeciId, pin: '2580' })).json().trocaPinObrigatoria).toBe(false);
  });

  it(`bloqueia depois de ${acessoTeste.tentativas} erros seguidos, mesmo com o código certo`, async () => {
    const errado = pinValdeci === '1357' ? '2468' : '1357';
    for (let i = 1; i < acessoTeste.tentativas; i++) {
      expect((await post('/acesso/entrar', { pessoaId: valdeciId, pin: errado })).json().erro.codigo).toBe('codigo_errado');
    }
    const bloqueio = await post('/acesso/entrar', { pessoaId: valdeciId, pin: errado });
    expect(bloqueio.statusCode).toBe(423);
    expect(bloqueio.json().erro.codigo).toBe('bloqueado');
    expect((await post('/acesso/entrar', { pessoaId: valdeciId, pin: pinValdeci })).json().erro.codigo).toBe('bloqueado');

    const depois = new Date(Date.now() + (acessoTeste.bloqueioMinutos + 1) * 60_000);
    await expect(entrar(db, acessoTeste, valdeciId, pinValdeci, depois)).resolves.toMatchObject({ trocaPinObrigatoria: true });
    const reg = await db.selectFrom('auditoria').select('acao').where('entidade_id', '=', valdeciId).execute();
    expect(reg.map((r) => r.acao)).toContain('acesso.bloquear');
  });

  it('acertar zera a contagem de erros', async () => {
    const errado = pinValdeci === '1357' ? '2468' : '1357';
    for (let rodada = 0; rodada < 2; rodada++) {
      for (let i = 1; i < acessoTeste.tentativas; i++) await post('/acesso/entrar', { pessoaId: valdeciId, pin: errado });
      expect((await post('/acesso/entrar', { pessoaId: valdeciId, pin: pinValdeci })).statusCode).toBe(200);
    }
  });
});

describe('sessão', () => {
  it('sem token, token inventado ou depois de sair: 401', async () => {
    const token = await entrarDeVez(valdeciId, pinValdeci);
    expect((await get('/acesso/eu')).statusCode).toBe(401);
    expect((await get('/acesso/eu', 'inventado')).statusCode).toBe(401);
    expect((await post('/acesso/sair', {}, token)).statusCode).toBe(204);
    expect((await get('/acesso/eu', token)).json().erro.codigo).toBe('sem_sessao');
  });

  it('expira depois do tempo máximo', async () => {
    const { token } = await entrar(db, acessoTeste, valdeciId, pinValdeci, new Date(Date.now() - (acessoTeste.sessaoHoras + 1) * 3_600_000));
    expect((await get('/acesso/eu', token)).statusCode).toBe(401);
  });

  it('trocar de pessoa no mesmo aparelho: cada uma tem a própria sessão', async () => {
    const tokenV = await entrarDeVez(valdeciId, pinValdeci);
    const { pessoa, pinInicial } = (
      await post('/pessoas', { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' }, tokenV)
    ).json();
    const tokenC = await entrarDeVez(pessoa.id, pinInicial, '3691');
    expect((await get('/acesso/eu', tokenC)).json().pessoa.nome).toBe('Camila');
    expect((await get('/acesso/eu', tokenV)).json().pessoa.nome).toBe('Valdeci');
  });
});

describe('equipe pela API', () => {
  it('cadastrar devolve o PIN inicial uma vez; a listagem nunca mostra PIN', async () => {
    const token = await entrarDeVez(valdeciId, pinValdeci);
    const res = await post('/pessoas', { nome: 'Rafael Lima', cargo: 'Operador de caixa', perfil: 'caixa' }, token);
    expect(res.statusCode).toBe(201);
    expect(res.json().pinInicial).toMatch(/^\d{4}$/);
    const lista = await get('/pessoas', token);
    expect(JSON.stringify(lista.json())).not.toMatch(/pin/i);
  });

  it('atendente não lista a equipe, mas vê o próprio cadastro', async () => {
    const tokenV = await entrarDeVez(valdeciId, pinValdeci);
    const { pessoa, pinInicial } = (await post('/pessoas', { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' }, tokenV)).json();
    const tokenC = await entrarDeVez(pessoa.id, pinInicial, '3691');
    expect((await get('/pessoas', tokenC)).statusCode).toBe(403);
    expect((await get(`/pessoas/${valdeciId}`, tokenC)).statusCode).toBe(403);
    expect((await get(`/pessoas/${pessoa.id}`, tokenC)).json().nome).toBe('Camila');
    expect((await post('/pessoas', { nome: 'X', cargo: 'X', perfil: 'atendente' }, tokenC)).statusCode).toBe(403);
  });

  it('desativar derruba as sessões da pessoa na hora', async () => {
    const tokenV = await entrarDeVez(valdeciId, pinValdeci);
    const { pessoa, pinInicial } = (await post('/pessoas', { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' }, tokenV)).json();
    const tokenC = await entrarDeVez(pessoa.id, pinInicial, '3691');
    expect((await post(`/pessoas/${pessoa.id}/desativar`, { motivo: 'saiu da equipe' }, tokenV)).statusCode).toBe(200);
    expect((await get('/acesso/eu', tokenC)).statusCode).toBe(401);
  });

  it('redefinir o PIN: novo provisório, desbloqueia e derruba as sessões', async () => {
    const tokenV = await entrarDeVez(valdeciId, pinValdeci);
    const { pessoa, pinInicial } = (await post('/pessoas', { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' }, tokenV)).json();
    const tokenC = await entrarDeVez(pessoa.id, pinInicial, '3691');
    for (let i = 0; i < acessoTeste.tentativas; i++) await post('/acesso/entrar', { pessoaId: pessoa.id, pin: '9999' });

    const { pinProvisorio } = (await post(`/pessoas/${pessoa.id}/redefinir-pin`, { motivo: 'esqueceu o código' }, tokenV)).json();
    expect((await get('/acesso/eu', tokenC)).statusCode).toBe(401);
    const res = await post('/acesso/entrar', { pessoaId: pessoa.id, pin: pinProvisorio });
    expect(res.json().trocaPinObrigatoria).toBe(true);
  });

  it('corpo inválido devolve 400 com a explicação', async () => {
    const token = await entrarDeVez(valdeciId, pinValdeci);
    const res = await post('/pessoas', { nome: 'Sem perfil' }, token);
    expect(res.statusCode).toBe(400);
    expect(res.json().erro.codigo).toBe('dados_invalidos');
  });

  it('a última conta com acesso total continua protegida pela API (critério 30)', async () => {
    const token = await entrarDeVez(valdeciId, pinValdeci);
    const res = await app.inject({
      method: 'PATCH',
      url: `/pessoas/${valdeciId}`,
      payload: { perfil: 'gerente' },
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().erro.codigo).toBe('ultima_conta_acesso_total');
  });
});

describe('modo PDV com o código de um proprietário (INT-005 d)', () => {
  it('a atendente liga com o código do Valdeci; código de outra pessoa ou errado não vale; fica nos logs', async () => {
    const tokenV = await entrarDeVez(valdeciId, pinValdeci, '2580');
    const { pessoa, pinInicial } = (await post('/pessoas', { nome: 'Camila', cargo: 'Atendente', perfil: 'atendente' }, tokenV)).json();
    const tokenC = await entrarDeVez(pessoa.id, pinInicial, '3691');

    // A própria Camila não é proprietária: o código dela não autoriza.
    const dela = await post('/aparelho/modo-pdv', { nome: 'Camila', pin: '3691', ligar: true }, tokenC);
    expect(dela.json().erro.codigo).toBe('so_proprietario');
    // Código errado do Valdeci: recusado e contado nas tentativas dele.
    expect((await post('/aparelho/modo-pdv', { nome: 'valdeci', pin: '1111', ligar: true }, tokenC)).json().erro.codigo).toBe('codigo_errado');
    expect((await db.selectFrom('pessoa').select('tentativas_falhas').where('id', '=', valdeciId).executeTakeFirstOrThrow()).tentativas_falhas).toBe(1);

    const ok = await post('/aparelho/modo-pdv', { nome: 'valdeci', pin: '2580', ligar: true }, tokenC);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ autorizadoPor: 'Valdeci' });
    const log = await db.selectFrom('auditoria').selectAll().where('acao', '=', 'aparelho.modo_pdv_ligado').executeTakeFirstOrThrow();
    expect(log).toMatchObject({ autor_id: pessoa.id, autorizador_id: valdeciId });
    // Quem está no aparelho continua sendo a Camila; o Valdeci não ganhou sessão nova.
    expect((await get('/acesso/eu', tokenC)).json().pessoa.id).toBe(pessoa.id);
    // Sem sessão no aparelho, não dá.
    expect((await post('/aparelho/modo-pdv', { nome: 'valdeci', pin: '2580', ligar: false })).statusCode).toBe(401);
  });
});
