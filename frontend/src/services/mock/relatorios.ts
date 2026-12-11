import type { RelatoriosService } from '../contracts/relatorios';
import { CAIXAS_DO_RELATORIO, ENTREGAS_DO_RELATORIO, REPORTS, VENDAS_DETALHADAS } from '@/mocks/relatorios';

/** Demonstração: até uma semana usa a semana de exemplo; mais que isso, o mês. */
export const mockRelatorios: RelatoriosService = {
  async periodo(p) {
    const dias = Math.round((Date.parse(p.ate) - Date.parse(p.de)) / 86_400_000) + 1;
    return { ...(dias <= 7 ? REPORTS.semana : REPORTS.mes), label: p.rotulo };
  },
  async vendasDetalhadas() {
    return structuredClone(VENDAS_DETALHADAS);
  },
  async entregas() {
    return structuredClone(ENTREGAS_DO_RELATORIO);
  },
  async caixa(id) {
    const c = CAIXAS_DO_RELATORIO[id] ?? CAIXAS_DO_RELATORIO['cx-juliana'];
    if (!c) throw new Error('Caixa não encontrado');
    return structuredClone({ ...c, id });
  },
};
