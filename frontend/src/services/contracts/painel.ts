import type { PainelData, SalesPeriod } from '@/domain/painel';

/** Painel dos proprietários. Futuro: GET agregado por período, em tempo real. */
export interface PainelService {
  getPainel(): Promise<PainelData>;
  /** "Outras datas": vendas de um intervalo (AAAA-MM-DD, as duas inclusas), comparado com o anterior do mesmo tamanho. */
  getPeriodo(de: string, ate: string): Promise<SalesPeriod>;
  /** Saldo informado manualmente (estimativa; não é o saldo do banco). */
  informarSaldo(valor: number): Promise<void>;
}
