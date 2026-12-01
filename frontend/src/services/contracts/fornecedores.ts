import type { FormaCompra, Supplier } from '@/domain/fornecedores';

export interface CompraNaHora {
  fornecedorId: string;
  valor: number;
  descricao: string;
  forma: FormaCompra;
  /** Quem registrou. */
  por: string;
}

/**
 * Fornecedores e compras. A compra paga na hora sai do caixa do turno
 * (dinheiro) ou vira despesa paga no financeiro (Pix ou cartão).
 * Futuro: API + cadastro de fornecedor.
 */
export interface FornecedoresService {
  snapshot(): Supplier[];
  subscribe(listener: () => void): () => void;
  registrarCompraNaHora(c: CompraNaHora): Promise<void>;
}
