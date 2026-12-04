import type { Configuracoes } from '@/domain/configuracoes';

/** Configurações do restaurante. Cada seção salva sozinha; quem pode, o backend confere (D-06, CFG-001). */
export interface ConfiguracoesService {
  get(): Promise<Configuracoes>;
  salvarRestaurante(r: Configuracoes['restaurante']): Promise<void>;
  salvarHorarios(h: Pick<Configuracoes, 'turnos' | 'horarios' | 'especiais'>): Promise<void>;
  salvarEntrega(e: Configuracoes['entrega']): Promise<void>;
  salvarServico(s: Configuracoes['servico']): Promise<void>;
  salvarCardapio(c: Configuracoes['cardapio']): Promise<void>;
  salvarSalao(s: Configuracoes['salao']): Promise<void>;
  salvarCaixa(c: Configuracoes['caixa']): Promise<void>;
  salvarPagamento(p: Configuracoes['pagamento']): Promise<void>;
  salvarEstoque(e: Configuracoes['estoque']): Promise<void>;
  /** Para o Receber pagamento (PAG-002): as bandeiras de vale aceitas. */
  bandeirasVale(): Promise<string[]>;
  /** Para a cozinha: minutos em preparo a partir dos quais o pedido fica destacado. */
  atrasoCozinha(): Promise<number>;
}
