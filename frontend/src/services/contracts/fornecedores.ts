import type { Supplier } from '@/domain/fornecedores';

export interface CompraNaHora {
  fornecedorId: string;
  valor: number;
  descricao: string;
  /** 'caixa' ou o id da conta financeira de onde saiu. */
  origem: string;
  /** Categoria da despesa (Financeiro). */
  categoria: string;
  /** Quem registrou. */
  por: string;
}

/**
 * Fornecedores e compras. A compra paga na hora sai do caixa do turno (dinheiro) ou de uma conta,
 * e fica no histórico do fornecedor.
 */
export interface FornecedoresService {
  snapshot(): Supplier[];
  /** Com o servidor: já chegou a primeira carga? (a tela mostra o esqueleto até lá) */
  carregado?(): boolean;
  subscribe(listener: () => void): () => void;
  registrarCompraNaHora(c: CompraNaHora): Promise<void>;
  /** FIN-030: CPF ou CNPJ opcional e único; nome parecido pede confirmação (`codigo` 'nome_parecido'). */
  cadastrar(f: { nome: string; documento?: string; contato?: string; observacoes?: string; confirmarParecido?: boolean }): Promise<void>;
  /** C-Q05, FIN-019: como a falta foi resolvida com o fornecedor. */
  resolverPendencia(id: string, resolucao: 'abatimento' | 'credito' | 'reembolso' | 'entregue_depois', observacao: string): Promise<void>;
}
