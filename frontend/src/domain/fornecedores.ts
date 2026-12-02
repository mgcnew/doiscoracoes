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
  /** Faltas de mercadoria esperando acerto com o fornecedor (C-Q05). */
  pendencias?: Array<{ id: string; texto: string; valor: number }>;
}

