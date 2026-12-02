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

/** Faz a chamada e devolve o JSON. Erros da API viram ApiError; falha de rede, status 0. */
export async function api<T>(method: string, path: string, body?: unknown, token = tokenStore.get()): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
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
    throw new ApiError(res.status, erro?.codigo ?? 'erro', erro?.mensagem ?? 'Não foi possível concluir. Tente de novo.');
  }
  return data as T;
}
