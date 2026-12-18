/**
 * Cliente da API. A base vem de VITE_API_URL (no desenvolvimento, `/api`, que o Vite
 * repassa para o backend). O token da sessão fica no sessionStorage desta aba.
 */
const BASE = import.meta.env.VITE_API_URL ?? '';
const TOKEN_KEY = 'dc.sessao';

export class ApiError extends Error {
  readonly status: number;
  readonly codigo: string;

  constructor(status: number, codigo: string, mensagem: string) {
    super(mensagem);
    this.name = 'ApiError';
    this.status = status;
    this.codigo = codigo;
  }
}

export const tokenStore = {
  get(): string | null {
    try {
      return window.sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string | null) {
    try {
      if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
      else window.sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* armazenamento indisponível: a sessão vale só enquanto a página estiver aberta */
    }
  },
};

/**
 * EST-10: código do aparelho do restaurante (o computador do caixa). Fica no localStorage,
 * vale para todas as abas e sobrevive a fechar o navegador; vai em cada chamada.
 */
const APARELHO_KEY = 'dc.aparelho';
export const aparelhoStore = {
  get(): string | null {
    try {
      return window.localStorage.getItem(APARELHO_KEY);
    } catch {
      return null;
    }
  },
  set(codigo: string | null) {
    try {
      if (codigo) window.localStorage.setItem(APARELHO_KEY, codigo);
      else window.localStorage.removeItem(APARELHO_KEY);
    } catch {
      /* sem armazenamento, o aparelho não fica marcado */
    }
  },
};

/** Avisado quando a API recusa a sessão em uso (encerrada, ou fora da rede do restaurante). */
export const SESSAO_ENCERRADA = 'dc:sessao-encerrada';

/** Faz a chamada e devolve o JSON. Erros da API viram ApiError; falha de rede, status 0. */
export async function api<T>(method: string, path: string, body?: unknown, token = tokenStore.get()): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const aparelho = aparelhoStore.get();
  if (aparelho) headers['x-aparelho'] = aparelho;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'sem_conexao', 'Sem conexão com o servidor. Confira a internet e tente de novo.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const erro = (data as { erro?: { codigo?: string; mensagem?: string } } | null)?.erro;
    const e = new ApiError(res.status, erro?.codigo ?? 'erro', erro?.mensagem ?? 'Não foi possível concluir. Tente de novo.');
    // Só a sessão da aba: a entrada (sem token) trata o próprio erro.
    if (token && token === tokenStore.get() && (e.codigo === 'sem_sessao' || e.codigo === 'fora_da_escala' || e.codigo === 'fora_do_restaurante')) {
      window.dispatchEvent(new CustomEvent(SESSAO_ENCERRADA, { detail: e.message }));
    }
    throw e;
  }
  return data as T;
}

/** Baixa um arquivo (documento anexado) com a sessão da aba. Erros viram ApiError, como em `api`. */
export async function apiArquivo(path: string): Promise<Blob> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { headers });
  } catch {
    throw new ApiError(0, 'sem_conexao', 'Sem conexão com o servidor. Confira a internet e tente de novo.');
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { erro?: { codigo?: string; mensagem?: string } } | null;
    throw new ApiError(res.status, data?.erro?.codigo ?? 'erro', data?.erro?.mensagem ?? 'Não foi possível abrir o arquivo.');
  }
  return res.blob();
}

/**
 * Chamada que manda ou recebe arquivo (EST-07a: backup), com a sessão e o aparelho da aba. Devolve
 * a resposta já conferida; erros da API viram ApiError, como em `api`.
 */
export async function apiBinario(method: string, path: string, init: { json?: unknown; arquivo?: Blob; headers?: Record<string, string> } = {}): Promise<Response> {
  const headers: Record<string, string> = { ...init.headers };
  const token = tokenStore.get();
  if (token) headers.authorization = `Bearer ${token}`;
  const aparelho = aparelhoStore.get();
  if (aparelho) headers['x-aparelho'] = aparelho;
  if (init.json !== undefined) headers['content-type'] = 'application/json';
  if (init.arquivo) headers['content-type'] = 'application/octet-stream';
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: init.arquivo ?? (init.json === undefined ? undefined : JSON.stringify(init.json)) });
  } catch {
    throw new ApiError(0, 'sem_conexao', 'Sem conexão com o servidor. Confira a internet e tente de novo.');
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { erro?: { codigo?: string; mensagem?: string } } | null;
    throw new ApiError(res.status, data?.erro?.codigo ?? 'erro', data?.erro?.mensagem ?? 'Não foi possível concluir. Tente de novo.');
  }
  return res;
}
