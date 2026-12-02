import type { Catalogo, DadosProduto, NovoProduto, PrecoDe } from '@/domain/produtos';

/**
 * Produtos e cardápio: o catálogo único (D-02). Com a API, quem tem "Alterar preços"
 * edita e cadastra; quem tem "Ligar e desligar produtos" só liga e desliga. Erros
 * chegam como Error com a mensagem para a tela.
 */
export interface ProdutosService {
  /** Catálogo com o preço de agora (canal salão, para a administração). */
  catalogo(): Promise<Catalogo>;
  definirDisponivel(id: string, disponivel: boolean): Promise<void>;
  salvar(id: string, dados: DadosProduto, precos: PrecoDe[]): Promise<void>;
  criar(produto: NovoProduto): Promise<void>;
}
