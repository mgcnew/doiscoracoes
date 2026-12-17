import type { Catalogo, CategoriaAdm, DadosComplemento, DadosProduto, EstruturaCatalogo, NovoProduto, PrecoDe, TamanhoAdm } from '@/domain/produtos';

/**
 * Produtos e cardápio: o catálogo único (D-02). Com a API, quem tem "Alterar preços"
 * edita e cadastra; quem tem "Ligar e desligar produtos" só liga e desliga. Erros
 * chegam como Error com a mensagem para a tela.
 */
export interface ProdutosService {
  /** Catálogo com o preço de agora (canal salão, para a administração). */
  catalogo(): Promise<Catalogo>;
  definirDisponivel(id: string, disponivel: boolean, variacaoId?: string): Promise<void>;
  salvar(id: string, dados: DadosProduto, precos: PrecoDe[]): Promise<void>;
  /** Devolve o id, para a foto escolhida no cadastro subir logo depois. */
  criar(produto: NovoProduto): Promise<{ id: string }>;

  /** Categorias, tamanhos, bordas e adicionais, inclusive desativados (administração). */
  estrutura(): Promise<EstruturaCatalogo>;
  criarCategoria(nome: string): Promise<void>;
  alterarCategoria(id: string, mudanca: Partial<Pick<CategoriaAdm, 'nome' | 'ordem' | 'ativo'>>): Promise<void>;
  /** CAT-001: os tamanhos que a categoria usa. */
  definirTamanhosDaCategoria(id: string, tamanhos: string[]): Promise<void>;
  criarTamanho(nome: string, fatias: number | null): Promise<void>;
  alterarTamanho(id: string, mudanca: Partial<Pick<TamanhoAdm, 'nome' | 'fatias' | 'ordem' | 'ativo'>>): Promise<void>;
  criarComplemento(tipo: 'borda' | 'adicional', dados: Omit<DadosComplemento, 'ativo'>): Promise<void>;
  alterarComplemento(id: string, dados: DadosComplemento): Promise<void>;
  /** Acabou a borda: some do pedido até voltar. */
  definirDisponivelComplemento(id: string, disponivel: boolean): Promise<void>;
}
