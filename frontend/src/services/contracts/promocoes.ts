import type { NovaPromocao, Promocao } from '@/domain/produtos';

/** Promoções (C-11). A vigência e o preço são aplicados no backend, para todas as telas. */
export interface PromocoesService {
  listar(): Promise<Promocao[]>;
  definirEstado(id: string, estado: 'ativa' | 'pausada'): Promise<void>;
  /** Devolve o id, para a imagem escolhida no cadastro subir logo depois. */
  criar(p: NovaPromocao): Promise<{ id: string }>;
  /** Muda na hora, valendo só para o que for lançado depois (PRC-004). */
  alterar(id: string, p: NovaPromocao): Promise<void>;
  /** Termina ontem: sai do preço de hoje e fica no histórico. */
  encerrar(id: string): Promise<void>;
  /** Só a que nunca foi usada em pedido; a usada se encerra. */
  excluir(id: string): Promise<void>;
}
