import type { Configuracoes } from '@/domain/configuracoes';

/** Configurações do restaurante. Só proprietários alteram (decisão 6). */
export interface ConfiguracoesService {
  get(): Promise<Configuracoes>;
  salvar(c: Configuracoes): Promise<void>;
}
