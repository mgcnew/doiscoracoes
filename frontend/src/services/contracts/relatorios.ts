import type { CaixaDoRelatorio, EntregaDetalhada, FiltrosLog, PaginaDeLogs, PeriodoRel, ReportPeriod, VendasDetalhadas } from '@/domain/relatorios';

/** Relatórios do período escolhido (REL-007): resumo, caixa, entregadores, serviço e o detalhe das vendas. */
export interface RelatoriosService {
  periodo(p: PeriodoRel): Promise<ReportPeriod>;
  vendasDetalhadas(p: PeriodoRel): Promise<VendasDetalhadas>;
  /** REL-007 (e): um caixa aberto, com cada lançamento e o recebido fora da gaveta. */
  caixa(id: string): Promise<CaixaDoRelatorio>;
  /** REL-007 (f): cada entrega do período, com quem levou. */
  entregas(p: PeriodoRel): Promise<EntregaDetalhada[]>;
  /** LOG-001: cada alteração do sistema, com filtros e 50 por página; só os proprietários. */
  logs(f: FiltrosLog): Promise<PaginaDeLogs>;
}
