import type { PainelData } from '@/domain/painel';

/** Painel dos proprietários. Futuro: GET agregado por período, em tempo real. */
export interface PainelService {
  getPainel(): Promise<PainelData>;
  /** Saldo informado manualmente (estimativa; não é o saldo do banco). */
  informarSaldo(valor: number): Promise<void>;
}
