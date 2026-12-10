import type { AvisoOculto, PainelData, PeriodKey, SalesPeriod } from '@/domain/painel';

/** Painel dos proprietários. Futuro: GET agregado por período, em tempo real. */
export interface PainelService {
  /** O painel com o período de hoje. */
  getPainel(): Promise<PainelData>;
  /** Vendas de outro período pronto (ontem, semana, mês), só quando a pessoa escolhe. */
  getPeriodoPronto(chave: PeriodKey): Promise<SalesPeriod>;
  /** "Outras datas": vendas de um intervalo (AAAA-MM-DD, as duas inclusas), comparado com o anterior do mesmo tamanho. */
  getPeriodo(de: string, ate: string): Promise<SalesPeriod>;
  /** Saldo informado manualmente (estimativa; não é o saldo do banco). */
  informarSaldo(valor: number): Promise<void>;
  /** AVI-002: limpar ou adiar avisos do sino, ou mostrar de novo (tipos em `mostrar`). Devolve os escondidos de agora. */
  ocultarAvisos(e: { avisos?: AvisoOculto[]; mostrar?: string[] }): Promise<AvisoOculto[]>;
}
