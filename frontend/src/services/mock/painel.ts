import type { PainelService } from '../contracts/painel';
import { PAINEL } from '@/mocks/painel';

let data = structuredClone(PAINEL);

export const mockPainel: PainelService = {
  async getPainel() {
    return data;
  },
  async getPeriodo(de, ate) {
    // Simulado: os números do mês, com o rótulo das datas escolhidas.
    const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
    return { ...data.periods.mes, key: 'outro', label: 'Outras datas', subtitle: `De ${dm(de)} a ${dm(ate)}`, short: 'outras datas' };
  },
  async informarSaldo(valor) {
    data = { ...data, projecao: { ...data.projecao, saldoInformado: valor, saldoInformadoEm: 'agora' } };
  },
};
