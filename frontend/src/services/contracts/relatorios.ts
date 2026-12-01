import type { ReportKey, ReportPeriod } from '@/domain/relatorios';

/** Relatórios por período. Futuro: GET agregado no backend, com datas escolhidas. */
export interface RelatoriosService {
  getRelatorios(): Promise<Record<ReportKey, ReportPeriod>>;
}
