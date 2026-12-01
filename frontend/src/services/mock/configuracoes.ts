import type { ConfiguracoesService } from '../contracts/configuracoes';
import { CONFIGURACOES } from '@/mocks/configuracoes';

let data = structuredClone(CONFIGURACOES);

/** SIMULADO: o que é salvo vale até recarregar a página e não muda o resto do sistema. */
export const mockConfiguracoes: ConfiguracoesService = {
  async get() {
    return structuredClone(data);
  },
  async salvar(c) {
    data = structuredClone(c);
  },
};
