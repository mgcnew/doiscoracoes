import type { StockCat, StockItem, StockUnit } from '@/domain/estoque';

/** Estoque (FIN-020 a FIN-022). O saldo é a soma dos movimentos: contar registra o ajuste. */
export interface EstoqueService {
  snapshot(): StockItem[];
  /** Com o servidor: já chegou a primeira carga? (a tela mostra o esqueleto até lá) */
  carregado?(): boolean;
  subscribe(listener: () => void): () => void;
  salvarContagem(id: string, contado: number, por: string): Promise<void>;
  definirDisponivel(id: string, disponivel: boolean): Promise<void>;
  criarItem(i: { nome: string; cat: StockCat; u: StockUnit; min: number }): Promise<StockItem>;
  /** FIN-020: perda, quebra ou vencimento, com motivo. */
  registrarPerda(id: string, quantidade: number, motivo: string): Promise<void>;
  /** FIN-024: data de validade de referência (aaaa-mm-dd), ou null para tirar. */
  definirValidade(id: string, validade: string | null): Promise<void>;
  /** EST-002: produtos vendidos por unidade ainda sem controle, e ligar vários de uma vez (devolve quantos). */
  produtosSemControle(): Promise<Array<{ id: string; nome: string; categoria: string }>>;
  controlarNoEstoque(produtoIds: string[]): Promise<number>;
}
