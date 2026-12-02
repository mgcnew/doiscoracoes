import type { NovaPromocao, Promocao } from '@/domain/produtos';

/** Promoções (C-11). A vigência e o preço são aplicados no backend, para todas as telas. */
export interface PromocoesService {
  listar(): Promise<Promocao[]>;
  definirEstado(id: string, estado: 'ativa' | 'pausada'): Promise<void>;
  criar(p: NovaPromocao): Promise<void>;
}
