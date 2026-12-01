import type { PainelService } from '../contracts/painel';
import { PAINEL } from '@/mocks/painel';

let data = structuredClone(PAINEL);

export const mockPainel: PainelService = {
  async getPainel() {
    return data;
  },
  async informarSaldo(valor) {
    data = { ...data, projecao: { ...data.projecao, saldoInformado: valor, saldoInformadoEm: 'agora' } };
  },
};
