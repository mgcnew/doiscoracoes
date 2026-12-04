import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { httpAuth, toStaffUser } from './auth';
import { SESSAO_ENCERRADA, aparelhoStore, api, tokenStore } from './client';

afterEach(() => vi.unstubAllGlobals());

/** Responde às chamadas na ordem dada e guarda o que foi pedido. */
function fakeFetch(...respostas: Array<{ status: number; body?: unknown }>) {
  const chamadas: Array<{ url: string; init: RequestInit }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      chamadas.push({ url, init });
      const r = respostas.shift() ?? { status: 500 };
      return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status });
    }),
  );
  return chamadas;
}

const pessoa = { id: 'p1', nome: 'Paulo Henrique', apelido: null, cargo: 'Garçom', perfil: 'atendente' as const, telaInicial: 'pedidos' as const };

describe('toStaffUser', () => {
  it('monta iniciais, cargo e a tela inicial escolhida (C-06)', () => {
    expect(toStaffUser(pessoa)).toMatchObject({ initials: 'PH', name: 'Paulo Henrique', roleLabel: 'Garçom', homePath: '/pedidos', avatar: 'blue' });
    expect(toStaffUser({ ...pessoa, nome: 'Valdeci', perfil: 'proprietario', cargo: 'Proprietário', telaInicial: null })).toMatchObject({
      initials: 'VA',
      homePath: '/inicio',
    });
    expect(toStaffUser({ ...pessoa, apelido: 'Paulinho' }).name).toBe('Paulinho');
  });
});

describe('httpAuth', () => {
  it('não é demonstração', () => expect(httpAuth.demo).toBe(false));

  it('entrar com PIN provisório pede a troca, e a troca usa o token da entrada', async () => {
    const chamadas = fakeFetch(
      { status: 200, body: { token: 'tok', pessoa, trocaPinObrigatoria: true } },
      { status: 204 },
    );
    const r = await httpAuth.verifyPin('Paulo', '4821');
    expect(r).toMatchObject({ ok: true, mustChangePin: true });
    expect(await httpAuth.changePin('4821', '2580')).toEqual({ ok: true });
    expect(chamadas[1]!.url).toBe('/acesso/trocar-pin');
    expect((chamadas[1]!.init.headers as Record<string, string>).authorization).toBe('Bearer tok');
  });

  it('traduz os erros da API para a tela', async () => {
    fakeFetch(
      { status: 401, body: { erro: { codigo: 'codigo_errado', mensagem: 'Código errado' } } },
      { status: 423, body: { erro: { codigo: 'bloqueado', mensagem: 'Muitos códigos errados. Tente de novo às 21:05' } } },
    );
    expect(await httpAuth.verifyPin('Paulo', '0000')).toMatchObject({ ok: false, reason: 'codigo_errado' });
    expect(await httpAuth.verifyPin('Paulo', '0000')).toEqual({
      ok: false,
      reason: 'bloqueado',
      message: 'Muitos códigos errados. Tente de novo às 21:05',
    });
  });

  it('sem servidor, avisa que não há conexão', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));
    expect(await httpAuth.verifyPin('Paulo', '1357')).toMatchObject({ ok: false, reason: 'indisponivel', message: expect.stringMatching(/conexão/) });
  });

  it('PIN fraco na troca volta com a mensagem do servidor', async () => {
    fakeFetch({ status: 422, body: { erro: { codigo: 'pin_fraco', mensagem: 'Escolha um código sem números todos iguais' } } });
    expect(await httpAuth.changePin('4821', '1111')).toMatchObject({ ok: false, reason: 'pin_fraco' });
  });
});

describe('acesso pela rede do restaurante (EST-10)', () => {
  // Os testes rodam no Node: uma janela mínima, com armazenamento e eventos.
  beforeEach(() => {
    const dados = new Map<string, string>();
    const storage = { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => dados.set(k, v), removeItem: (k: string) => dados.delete(k) };
    vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: storage, sessionStorage: storage }));
  });
  afterEach(() => {
    aparelhoStore.set(null);
    tokenStore.set(null);
  });

  it('a tela de entrada só sabe se está fora da rede, e a entrada vai pelo nome digitado', async () => {
    const chamadas = fakeFetch(
      { status: 200, body: { foraDaRede: true, semCadastro: false } },
      { status: 403, body: { erro: { codigo: 'fora_do_restaurante', mensagem: 'Você só pode usar o sistema conectado ao Wi-Fi do restaurante' } } },
    );
    expect(await httpAuth.telaDeEntrada()).toEqual({ foraDaRede: true, semCadastro: false });
    expect(await httpAuth.verifyPin('Paulo', '3691')).toMatchObject({ ok: false, reason: 'fora_do_restaurante' });
    expect(JSON.parse(chamadas[1]!.init.body as string)).toEqual({ nome: 'Paulo', pin: '3691' });
  });

  it('o aparelho do restaurante manda o próprio código em cada chamada', async () => {
    const chamadas = fakeFetch({ status: 200, body: {} });
    aparelhoStore.set('cod-caixa');
    await api('GET', '/impressoes/pendentes');
    expect((chamadas[0]!.init.headers as Record<string, string>)['x-aparelho']).toBe('cod-caixa');
  });

  it('sessão recusada fora da rede avisa a tela para voltar à entrada', async () => {
    fakeFetch({ status: 403, body: { erro: { codigo: 'fora_do_restaurante', mensagem: 'Só pelo Wi-Fi do restaurante' } } });
    tokenStore.set('tok');
    const avisos: string[] = [];
    const ouvir = (e: Event) => avisos.push((e as CustomEvent<string>).detail);
    window.addEventListener(SESSAO_ENCERRADA, ouvir);
    await expect(api('GET', '/pedidos/andamento')).rejects.toThrow();
    window.removeEventListener(SESSAO_ENCERRADA, ouvir);
    expect(avisos).toEqual(['Só pelo Wi-Fi do restaurante']);
  });
});
