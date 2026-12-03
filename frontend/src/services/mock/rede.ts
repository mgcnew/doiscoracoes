import type { RedeService } from '../contracts/rede';

/** Na demonstração não há servidor para conferir a rede: a regra só existe com a API. */
export const mockRede: RedeService = {
  async situacao() {
    return { disponivel: false, exigir: false, esteEndereco: '', esteNaRede: false, esteMarcado: false, aparelhos: [] };
  },
  async definirExigencia() {},
  async marcarEsteAparelho() {},
  async remover() {},
};
