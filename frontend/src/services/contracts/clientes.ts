import type { Fidelidade } from '@/domain/fidelidade';
import type { AlteracaoCliente, Customer } from '@/domain/clientes';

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
  /** Novo pedido (CLI-001): o cliente deste telefone, ou nada. */
  porTelefone(telefone: string): Promise<Customer | null>;
  /** Escolher cliente (fiado): busca no servidor sem mexer na lista da tela. */
  procurar(texto: string): Promise<Customer[]>;
  alterar(id: string, dados: AlteracaoCliente): Promise<void>;
  /** C-Q06, C-Q15: limite do fiado em centavos (null = sem limite) e restrição de crédito. */
  definirCredito(id: string, limite: number | null, restricao: boolean): Promise<void>;
  /** FID-001: selos, adesivos e troféus do cliente (na ficha). */
  fidelidade(id: string): Promise<Fidelidade>;
  /** CLI-004: endereço novo do cliente (montado dos campos com CEP). */
  adicionarEndereco(id: string, e: { rotulo: string; endereco: string; preferido: boolean }): Promise<void>;
  /** CLI-005: corrigir ou tirar um endereço salvo; muda o cadastro do cliente. */
  alterarEndereco(id: string, enderecoId: string, e: { rotulo: string; endereco: string; preferido: boolean }): Promise<void>;
  removerEndereco(id: string, enderecoId: string): Promise<void>;
  /** CLI-003: só os proprietários; motivo obrigatório ao bloquear, null desbloqueia. */
  bloquear(id: string, motivo: string | null): Promise<void>;
}
