/**
 * Erro previsto de uma regra de negócio. O tratador de erros da API devolve
 * `statusCode` e `code` como estão; a mensagem é mostrada à pessoa.
 */
export class ErroDeRegra extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(code: string, mensagem: string, statusCode = 422) {
    super(mensagem);
    this.name = 'ErroDeRegra';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export const semPermissao = (mensagem = 'Você não tem permissão para esta ação') =>
  new ErroDeRegra('sem_permissao', mensagem, 403);

export const naoEncontrado = (o_que: string) => new ErroDeRegra('nao_encontrado', `${o_que} não encontrado`, 404);

/** O valor que a consulta acabou de ler ou gravar; se faltar, é "não encontrado" (no lugar do `!`). */
export function existe<T>(valor: T | null | undefined, o_que: string): T {
  if (valor === null || valor === undefined) throw naoEncontrado(o_que);
  return valor;
}
