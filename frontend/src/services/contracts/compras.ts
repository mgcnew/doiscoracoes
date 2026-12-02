import type { NotaFiscal } from '@/domain/compras';

/** O que a pessoa conferiu: quantidade recebida, vínculo com o estoque e unidades por embalagem. */
export interface Conferencia {
  /** Por item da nota, na unidade base. */
  recebido: Record<string, number>;
  /** Item da nota → id do item de estoque. */
  vinculos: Record<string, string>;
  /** Unidades base por unidade da nota (fardo de 6 = 6). */
  fatores: Record<string, number>;
}

/**
 * Compra com nota fiscal (FIN-018): registrar a compra cria as contas a pagar pelo valor da nota;
 * a conferência dá entrada no estoque só do que chegou e registra a falta (C-Q05).
 */
export interface ComprasService {
  /** Nota já aberta para conferir: no simulado, a NF-e 4907 do design; com a API, nenhuma. */
  notaEmConferencia(): Promise<NotaFiscal | null>;
  /** Lê o XML da NF-e e sugere o vínculo de cada item com o estoque pelo nome. */
  lerXml(xml: string): Promise<NotaFiscal>;
  /** Registra a compra com todas as parcelas da nota e a conferência do que chegou. */
  confirmarCompra(nota: NotaFiscal, conferencia: Conferencia): Promise<{ pendencias: number }>;
}
