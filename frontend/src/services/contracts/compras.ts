import type { NotaFiscal } from '@/domain/compras';

/**
 * Compra com nota fiscal. Futuro: ler o XML da NF-e enviado e dar entrada no
 * estoque ao confirmar (ver PENDÊNCIAS).
 */
export interface ComprasService {
  /** SIMULADO: sempre a NF-e 4907 do design, qualquer que seja o arquivo. */
  notaEmConferencia(): Promise<NotaFiscal>;
  /**
   * Confirma a compra: cada parcela escolhida vira uma conta a pagar no
   * financeiro. No backend deve ser uma transação só (ver ARQUITETURA 3.4.1).
   */
  confirmarCompra(nota: NotaFiscal, parcelaIds: string[]): Promise<void>;
}
