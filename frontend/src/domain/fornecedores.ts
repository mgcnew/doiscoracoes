/** Fornecedores e compras registradas. */

export interface SupplierPurchase {
  data: string;
  titulo: string;
  sub: string;
  forma: string;
  valor: number;
}

export interface Supplier {
  id: string;
  nome: string;
  tipo: string;
  aberto: string;
  /** O design usa "[CNPJ DO FORNECEDOR]" como marcador: o dado real não foi informado. */
  dados: string;
  cards: Array<[string, string]>;
  hist: SupplierPurchase[];
}

/** Como uma compra paga na hora foi paga. */
export type FormaCompra = 'caixa' | 'pix' | 'cartao';

export const FORMA_COMPRA_LABEL: Record<FormaCompra, string> = { caixa: 'Dinheiro do caixa', pix: 'Pix', cartao: 'Cartão' };
