import type { ConfiguracoesService } from '../contracts/configuracoes';
import { CONFIGURACOES } from '@/mocks/configuracoes';
import type { Configuracoes } from '@/domain/configuracoes';

let data = structuredClone(CONFIGURACOES);
const guardar = (patch: Partial<Configuracoes>) => {
  data = structuredClone({ ...data, ...patch });
};

/** SIMULADO: o que é salvo vale até recarregar a página e não muda o resto do sistema. */
export const mockConfiguracoes: ConfiguracoesService = {
  async get() {
    return structuredClone(data);
  },
  async salvarRestaurante(restaurante) {
    guardar({ restaurante });
  },
  async salvarHorarios({ turnos, horarios, especiais }) {
    guardar({ turnos, horarios, especiais });
  },
  async salvarEntrega(entrega) {
    guardar({ entrega });
  },
  async salvarServico(servico) {
    guardar({ servico });
  },
  async salvarCardapio(cardapio) {
    guardar({ cardapio });
  },
  async salvarSalao(salao) {
    guardar({ salao });
  },
  async salvarCaixa(caixa) {
    guardar({ caixa });
  },
  async salvarPagamento(pagamento) {
    guardar({ pagamento });
  },
  async salvarEstoque(estoque) {
    guardar({ estoque });
  },
  async bandeirasVale() {
    return [...data.pagamento.bandeirasVale];
  },
  async atrasoCozinha() {
    return data.salao.atrasoCozinha;
  },
};
