import type { SituacaoRede } from '@/domain/rede';

/** Acesso pela rede do restaurante (EST-10). Só os proprietários. */
export interface RedeService {
  situacao(): Promise<SituacaoRede>;
  definirExigencia(exigir: boolean): Promise<void>;
  /** Marca o aparelho em uso como do restaurante; o código fica guardado nele. */
  marcarEsteAparelho(nome: string): Promise<void>;
  remover(id: string): Promise<void>;
}
