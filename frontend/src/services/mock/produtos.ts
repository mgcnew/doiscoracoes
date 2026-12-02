import type { ProdutosService } from '../contracts/produtos';
import type { Catalogo, Produto } from '@/domain/produtos';
import { CATALOGO } from '@/mocks/produtos';

/** SIMULADO: guarda na memória da aba. O preço de promoção não é recalculado aqui. */
let catalogo: Catalogo = structuredClone(CATALOGO);
let seq = 0;

function mudar(id: string, f: (p: Produto) => Produto) {
  catalogo = {
    ...catalogo,
    categorias: catalogo.categorias.map((c) => ({ ...c, produtos: c.produtos.map((p) => (p.id === id ? f(p) : p)) })),
  };
}

export const mockProdutos: ProdutosService = {
  async catalogo() {
    return structuredClone(catalogo);
  },
  async definirDisponivel(id, disponivel) {
    mudar(id, (p) => ({ ...p, disponivel }));
  },
  async salvar(id, dados, precos) {
    mudar(id, (p) => ({
      ...p,
      ...dados,
      variacoes: precos.map((x) => {
        const v = p.variacoes.find((y) => (y.tamanho?.id ?? null) === x.tamanhoId);
        const tamanho = catalogo.tamanhos.find((t) => t.id === x.tamanhoId) ?? null;
        return { id: v?.id ?? `${id}-${x.tamanhoId ?? 'u'}`, tamanho, base: x.centavos, preco: x.centavos, promocao: null };
      }),
    }));
  },
  async criar(n) {
    const id = `novo-${++seq}`;
    const produto: Produto = {
      id,
      nome: n.nome,
      descricao: n.descricao,
      tipo: n.tipo,
      disponivel: true,
      controlaEstoque: n.controlaEstoque,
      turnos: n.turnos,
      variacoes: n.precos.map((x) => ({
        id: `${id}-${x.tamanhoId ?? 'u'}`,
        tamanho: catalogo.tamanhos.find((t) => t.id === x.tamanhoId) ?? null,
        base: x.centavos,
        preco: x.centavos,
        promocao: null,
      })),
    };
    catalogo = { ...catalogo, categorias: catalogo.categorias.map((c) => (c.id === n.categoriaId ? { ...c, produtos: [...c.produtos, produto] } : c)) };
  },
};
