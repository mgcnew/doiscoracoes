import type { RelatoriosService } from '../contracts/relatorios';
import { REPORTS, VENDAS_DETALHADAS } from '@/mocks/relatorios';

/** Demonstração: até uma semana usa a semana de exemplo; mais que isso, o mês. */
export const mockRelatorios: RelatoriosService = {
  async periodo(p) {
    const dias = Math.round((Date.parse(p.ate) - Date.parse(p.de)) / 86_400_000) + 1;
    return { ...(dias <= 7 ? REPORTS.semana : REPORTS.mes), label: p.rotulo };
  },
  async vendasDetalhadas() {
    return structuredClone(VENDAS_DETALHADAS);
  },
};
