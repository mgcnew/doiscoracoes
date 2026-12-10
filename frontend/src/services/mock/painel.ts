import type { PainelService } from '../contracts/painel';
import { PAINEL } from '@/mocks/painel';

let data = structuredClone(PAINEL);

export const mockPainel: PainelService = {
  async getPainel() {
    return data;
  },
  async getPeriodoPronto(chave) {
    const p = data.periods[chave];
    if (!p) throw new Error('Período sem dados');
    return p;
  },
  async getPeriodo(de, ate) {
    // Simulado: os números do mês, com o rótulo das datas escolhidas.
    const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
    const mes = data.periods.mes;
    if (!mes) throw new Error('Período sem dados');
    return { ...mes, key: 'outro', label: 'Outras datas', subtitle: `De ${dm(de)} a ${dm(ate)}`, short: 'outras datas' };
  },
  async informarSaldo(valor) {
    data = { ...data, projecao: { ...data.projecao, saldoInformado: valor, saldoInformadoEm: 'agora' } };
  },
  /** Demonstração: os avisos escondidos ficam em memória até recarregar. */
  async ocultarAvisos(e) {
    const ficam = (data.ocultos ?? []).filter((o) => !(e.mostrar ?? []).includes(o.tipo) && !(e.avisos ?? []).some((a) => a.tipo === o.tipo));
    data = { ...data, ocultos: [...ficam, ...(e.avisos ?? [])].filter((o) => !o.ate || Date.parse(o.ate) > Date.now()) };
    return data.ocultos ?? [];
  },
};
