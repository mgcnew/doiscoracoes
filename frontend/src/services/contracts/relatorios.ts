import type { PeriodoRel, ReportPeriod, VendasDetalhadas } from '@/domain/relatorios';

/** Relatórios do período escolhido (REL-007): resumo, caixa, entregadores, serviço e o detalhe das vendas. */
export interface RelatoriosService {
  periodo(p: PeriodoRel): Promise<ReportPeriod>;
  vendasDetalhadas(p: PeriodoRel): Promise<VendasDetalhadas>;
}
