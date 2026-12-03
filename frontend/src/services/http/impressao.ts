import type { ImpressaoService } from '../contracts/impressao';
import type { Comanda, Cupom, TipoComanda } from '@/domain/impressao';
import { api } from './client';

export const httpImpressao: ImpressaoService = {
  async pendentes() {
    const r = await api<{ comandas: Array<{ id: string; tipo: TipoComanda; conteudo: Comanda }> }>('GET', '/impressoes/pendentes');
    return r.comandas.map((c) => ({ id: c.id, tipo: c.tipo, comanda: c.conteudo }));
  },
  async marcarImpressa(id) {
    return (await api<{ primeira: boolean }>('POST', `/impressoes/${id}/impressa`)).primeira;
  },
  async restaurante() {
    return (await api<{ restaurante: Cupom['restaurante'] }>('GET', '/configuracoes/integracoes')).restaurante;
  },
};
