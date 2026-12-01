import type { Promo } from '@/domain/produtos';

export type NovaPromocao = Omit<Promo, 'id'> & { st: 'agendada' | 'rascunho' };

/** Promoções do cardápio. Futuro: API + regra de vigência aplicada no backend. */
export interface PromocoesService {
  snapshot(): Promo[];
  subscribe(listener: () => void): () => void;
  definirAtiva(id: string, ativa: boolean): Promise<void>;
  criar(p: NovaPromocao): Promise<Promo>;
}
