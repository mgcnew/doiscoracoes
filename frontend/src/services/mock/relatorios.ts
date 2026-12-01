import type { RelatoriosService } from '../contracts/relatorios';
import { REPORTS } from '@/mocks/relatorios';

export const mockRelatorios: RelatoriosService = {
  async getRelatorios() {
    return REPORTS;
  },
};
