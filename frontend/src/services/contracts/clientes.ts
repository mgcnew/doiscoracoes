import type { Customer } from '@/domain/clientes';

export interface NovoCliente {
  nome: string;
  tel: string;
  endereco?: string;
  prefs: string[];
  /** Só proprietários e gerentes informam e veem a restrição completa. */
  restr?: string;
}

/**
 * Clientes. A implementação real deve devolver a restrição completa só para
 * proprietários e gerentes: aqui ela vem sempre e a tela apenas esconde.
 */
export interface ClientesService {
  snapshot(): Customer[];
  subscribe(listener: () => void): () => void;
  cadastrar(c: NovoCliente): Promise<Customer>;
}
