import type { CepService } from '../contracts/cep';
import { ApiError, api } from './client';

export const httpCep: CepService = {
  async buscar(cep) {
    try {
      return await api('GET', `/publico/cep/${cep.replace(/\D/g, '')}`, undefined, null);
    } catch (e) {
      if (e instanceof ApiError && e.codigo === 'cep_inexistente') return null;
      throw e;
    }
  },
  async cidades() {
    return (await api<{ cidades: string[] }>('GET', '/publico/cidades', undefined, null)).cidades;
  },
};
