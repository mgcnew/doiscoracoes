import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { criarPrimeiroProprietario } from '../src/acesso/pessoas.ts';
import { mesmaRede, normalizarIp } from '../src/acesso/rede.ts';
import { createDb } from '../src/db/index.ts';
import { acessoTeste, limparBanco, testDatabaseUrl } from './db.ts';

const db = createDb(testDatabaseUrl());
const app = buildApp({ db, acesso: acessoTeste });

afterAll(async () => {
  await app.close();
  await db.destroy();
});

const RESTAURANTE = '189.10.20.30';
const CASA = '200.1.1.1';

interface Opcoes {
  token?: string;
  ip?: string;
  aparelho?: string;
}
const chamar = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload: unknown, { token, ip = RESTAURANTE, aparelho }: Opcoes = {}) =>
  app.inject({
    method,
    url,
    remoteAddress: ip,
    ...(payload !== undefined && { payload: payload as object }),
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(aparelho && { 'x-aparelho': aparelho }) },
  });

async function entrarDeVez(pessoaId: string, provisorio: string, definitivo: string): Promise<string> {
  const { token } = (await chamar('POST', '/acesso/entrar', { pessoaId, pin: provisorio })).json();
  expect((await chamar('POST', '/acesso/trocar-pin', { pinAtual: provisorio, pinNovo: definitivo }, { token })).statusCode).toBe(204);
  return token;
}

let tokenV: string;
let garcom: { id: string; pin: string };
let entregador: { id: string; pin: string };

beforeEach(async () => {
  await limparBanco(db);
  const { pessoa, pinInicial } = await criarPrimeiroProprietario(db, { nome: 'Valdeci' });
  tokenV = await entrarDeVez(pessoa.id, pinInicial, '2580');
  const g = (await chamar('POST', '/pessoas', { nome: 'Paulo', cargo: 'Garçom', perfil: 'atendente' }, { token: tokenV })).json();
  garcom = { id: g.pessoa.id, pin: '3691' };
  await entrarDeVez(garcom.id, g.pinInicial, garcom.pin);
  const e = (await chamar('POST', '/pessoas', { nome: 'Vadson Araújo', apelido: 'Vadson', cargo: 'Motoboy', perfil: 'entregador' }, { token: tokenV })).json();
  entregador = { id: e.pessoa.id, pin: '4826' };
  await entrarDeVez(entregador.id, e.pinInicial, entregador.pin);
});

/** Marca o computador do caixa e liga a regra, os dois de dentro do restaurante. */
async function ligarRegra(): Promise<string> {
  const { codigo } = (await chamar('POST', '/configuracoes/aparelhos', { nome: 'Computador do caixa' }, { token: tokenV })).json();
  expect((await chamar('PUT', '/configuracoes/rede', { exigir: true }, { token: tokenV })).statusCode).toBe(204);
  return codigo;
}

describe('endereços da rede (EST-10)', () => {
  it('IPv4 vale o mesmo endereço; IPv6, o mesmo bloco /64', () => {
    const conhecidos = [{ ultimo_ipv4: RESTAURANTE, ultimo_ipv6: '2804:14c:5b81:8a3e::10' }];
    expect(mesmaRede(RESTAURANTE, conhecidos)).toBe(true);
    expect(mesmaRede(`::ffff:${RESTAURANTE}`, conhecidos)).toBe(true);
    expect(mesmaRede(CASA, conhecidos)).toBe(false);
    expect(mesmaRede('2804:14c:5b81:8a3e:aaaa:bbbb:cccc:5', conhecidos)).toBe(true);
    expect(mesmaRede('2804:14c:5b81:8a3f::5', conhecidos)).toBe(false);
    expect(normalizarIp('::ffff:10.0.0.1')).toBe('10.0.0.1');
  });
});

describe('acesso só pela rede do restaurante (EST-10)', () => {
  it('com a regra desligada, qualquer um entra de qualquer lugar', async () => {
    const lista = (await chamar('GET', '/acesso/pessoas', undefined, { ip: CASA })).json();
    expect(lista.foraDaRede).toBe(false);
    expect(lista.pessoas).toHaveLength(3);
    expect((await chamar('POST', '/acesso/entrar', { pessoaId: garcom.id, pin: garcom.pin }, { ip: CASA })).statusCode).toBe(200);
  });

  it('só liga com um aparelho do restaurante e de dentro da rede dele', async () => {
    expect((await chamar('PUT', '/configuracoes/rede', { exigir: true }, { token: tokenV })).json().erro.codigo).toBe('sem_aparelho');
    await chamar('POST', '/configuracoes/aparelhos', { nome: 'Computador do caixa' }, { token: tokenV });
    expect((await chamar('PUT', '/configuracoes/rede', { exigir: true }, { token: tokenV, ip: CASA })).json().erro.codigo).toBe('fora_da_rede');
    expect((await chamar('PUT', '/configuracoes/rede', { exigir: true }, { token: tokenV })).statusCode).toBe(204);
    const r = (await chamar('GET', '/configuracoes/rede', undefined, { token: tokenV })).json();
    expect(r).toMatchObject({ exigir: true, esteNaRede: true, aparelhos: [{ nome: 'Computador do caixa', ipv4: RESTAURANTE }] });
  });

  it('fora da rede, a lista de nomes some e o garçom não entra, nem com o código certo', async () => {
    await ligarRegra();
    expect((await chamar('GET', '/acesso/pessoas', undefined, { ip: CASA })).json()).toEqual({ pessoas: [], foraDaRede: true });
    expect((await chamar('GET', '/acesso/pessoas', undefined)).json().pessoas).toHaveLength(3);

    const deCasa = await chamar('POST', '/acesso/entrar', { pessoaId: garcom.id, pin: garcom.pin }, { ip: CASA });
    expect(deCasa.statusCode).toBe(403);
    expect(deCasa.json().erro.codigo).toBe('fora_do_restaurante');
    expect((await chamar('POST', '/acesso/entrar', { nome: 'paulo', pin: '0000' }, { ip: CASA })).json().erro.codigo).toBe('fora_do_restaurante');
    expect((await chamar('POST', '/acesso/entrar', { pessoaId: garcom.id, pin: garcom.pin })).statusCode).toBe(200);
  });

  it('a sessão aberta no restaurante não vale em casa', async () => {
    await ligarRegra();
    const { token } = (await chamar('POST', '/acesso/entrar', { pessoaId: garcom.id, pin: garcom.pin })).json();
    expect((await chamar('GET', '/pedidos/andamento', undefined, { token })).statusCode).toBe(200);
    const deCasa = await chamar('GET', '/pedidos/andamento', undefined, { token, ip: CASA });
    expect(deCasa.statusCode).toBe(403);
    expect(deCasa.json().erro.codigo).toBe('fora_do_restaurante');
  });

  it('com a permissão, entra de fora pelo nome digitado, sem acento nem maiúscula', async () => {
    await ligarRegra();
    const r = await chamar('POST', '/acesso/entrar', { nome: '  VADSON araujo ', pin: entregador.pin }, { ip: CASA });
    expect(r.statusCode).toBe(200);
    expect((await chamar('GET', '/entregas/minhas', undefined, { token: r.json().token, ip: CASA })).statusCode).not.toBe(403);
    expect((await chamar('POST', '/acesso/entrar', { nome: 'valdeci', pin: '2580' }, { ip: CASA })).statusCode).toBe(200);
    // Nome desconhecido: a mesma resposta de código errado.
    expect((await chamar('POST', '/acesso/entrar', { nome: 'Fulano', pin: '2580' }, { ip: CASA })).json().erro.codigo).toBe('codigo_errado');
  });

  it('o proprietário dá ou tira a permissão de alguém', async () => {
    await ligarRegra();
    const atual = (await chamar('GET', '/pessoas', undefined, { token: tokenV })).json();
    const paulo = (atual.pessoas ?? atual).find((p: { id: string }) => p.id === garcom.id);
    await chamar('PATCH', `/pessoas/${garcom.id}`, { permissoes: [...paulo.permissoes, 'acesso_externo'] }, { token: tokenV });
    expect((await chamar('POST', '/acesso/entrar', { pessoaId: garcom.id, pin: garcom.pin }, { ip: CASA })).statusCode).toBe(200);
  });

  it('o computador do caixa acompanha a troca de endereço feita pela operadora', async () => {
    const codigo = await ligarRegra();
    const NOVO = '189.10.99.1';
    expect((await chamar('POST', '/acesso/entrar', { pessoaId: garcom.id, pin: garcom.pin }, { ip: NOVO })).statusCode).toBe(403);
    // A tela da impressora do caixa chama o servidor já com o endereço novo.
    await chamar('GET', '/impressoes/pendentes', undefined, { token: tokenV, ip: NOVO, aparelho: codigo });
    expect((await chamar('POST', '/acesso/entrar', { pessoaId: garcom.id, pin: garcom.pin }, { ip: NOVO })).statusCode).toBe(200);
    expect((await chamar('POST', '/acesso/entrar', { pessoaId: garcom.id, pin: garcom.pin }, { ip: RESTAURANTE })).statusCode).toBe(403);
    // Código inventado não muda nada.
    await chamar('GET', '/acesso/pessoas', undefined, { ip: CASA, aparelho: 'inventado' });
    expect((await chamar('GET', '/acesso/pessoas', undefined, { ip: CASA })).json().foraDaRede).toBe(true);
  });

  it('não remove o último aparelho com a regra ligada; só proprietário mexe', async () => {
    await ligarRegra();
    const { aparelhos } = (await chamar('GET', '/configuracoes/rede', undefined, { token: tokenV })).json();
    expect((await chamar('DELETE', `/configuracoes/aparelhos/${aparelhos[0].id}`, undefined, { token: tokenV })).json().erro.codigo).toBe('ultimo_aparelho');
    expect((await chamar('PUT', '/configuracoes/rede', { exigir: false }, { token: tokenV, ip: CASA })).statusCode).toBe(204);
    expect((await chamar('DELETE', `/configuracoes/aparelhos/${aparelhos[0].id}`, undefined, { token: tokenV })).statusCode).toBe(204);

    const { token } = (await chamar('POST', '/acesso/entrar', { pessoaId: garcom.id, pin: garcom.pin })).json();
    expect((await chamar('GET', '/configuracoes/rede', undefined, { token })).statusCode).toBe(403);
  });
});
