import type { Customer } from '@/domain/clientes';

export interface NovoCliente {
  nome: string;
  tel: string;
  endereco?: string;
  prefs: string[];
  /** Só proprietários e gerentes informam e veem a restrição completa. */
  restr?: string;
  /** Telefone de outro cliente: a pessoa confirmou que é outra (FIN-032). */
  confirmarTelefone?: boolean;
}

/**
 * Clientes (FIN-032). Com a API, a restrição completa só vem para quem tem "Ver restrições
 * completas de clientes"; no simulado ela vem sempre e a tela esconde.
 */
export interface ClientesService {
  snapshot(): Customer[];
  /** Com o servidor: já chegou a primeira carga? (a tela mostra o esqueleto até lá) */
  carregado?(): boolean;
  subscribe(listener: () => void): () => void;
  cadastrar(c: NovoCliente): Promise<Customer>;
  /** Paginação: há mais clientes além dos carregados? */
  temMais(): boolean;
  /** Busca no servidor (nome ou telefone) e volta para a primeira página. */
  buscar(texto: string): Promise<void>;
  carregarMais(): Promise<void>;
}
