import type { ImpressaoService } from '../contracts/impressao';
import { CONFIGURACOES } from '@/mocks/configuracoes';

/** Na demonstração não há fila: as comandas só saem com a API. */
export const mockImpressao: ImpressaoService = {
  async pendentes() {
    return [];
  },
  async marcarImpressa() {
    return true;
  },
  async restaurante() {
    const r = CONFIGURACOES.restaurante;
    return { nome: r.nome, cnpj: r.cnpj, endereco: r.endereco, telefone: r.telefone };
  },
};
