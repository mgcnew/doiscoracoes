import { comFotos } from './fotos';
import type { ProdutosService } from '../contracts/produtos';
import type { Catalogo, EstruturaCatalogo, Produto } from '@/domain/produtos';
import { CATALOGO } from '@/mocks/produtos';

/** SIMULADO: guarda na memória da aba. O preço de promoção não é recalculado aqui. */
let catalogo: Catalogo = structuredClone(CATALOGO);
let seq = 0;
/** Estrutura simulada, montada do catálogo de exemplo na primeira vez. */
let estrutura: EstruturaCatalogo | null = null;
function estruturaAtual(): EstruturaCatalogo {
  estrutura ??= {
    categorias: catalogo.categorias.map((c, i) => ({ id: c.id, nome: c.nome, ordem: i, ativo: true, produtos: c.produtos.length })),
    tamanhos: catalogo.tamanhos.map((t, i) => ({ ...t, ordem: i, ativo: true, produtos: catalogo.categorias.flatMap((c) => c.produtos).filter((p) => p.variacoes.some((v) => v.tamanho?.id === t.id)).length })),
    complementos: (catalogo.complementos ?? []).map((c) => ({ ...c, ativo: true })),
  };
  return estrutura;
}
const mudarEstrutura = (f: (e: EstruturaCatalogo) => EstruturaCatalogo) => {
  estrutura = f(estruturaAtual());
};

function mudar(id: string, f: (p: Produto) => Produto) {
  catalogo = {
    ...catalogo,
    categorias: catalogo.categorias.map((c) => ({ ...c, produtos: c.produtos.map((p) => (p.id === id ? f(p) : p)) })),
  };
}

export const mockProdutos: ProdutosService = {
  async estrutura() {
    return structuredClone(estruturaAtual());
  },
  async criarCategoria(nome) {
    mudarEstrutura((e) => ({ ...e, categorias: [...e.categorias, { id: `cat-${++seq}`, nome, ordem: 99, ativo: true, produtos: 0 }] }));
  },
  async alterarCategoria(id, m) {
    mudarEstrutura((e) => ({ ...e, categorias: e.categorias.map((c) => (c.id === id ? { ...c, ...m } : c)) }));
  },
  async criarTamanho(nome, fatias) {
    mudarEstrutura((e) => ({ ...e, tamanhos: [...e.tamanhos, { id: `tam-${++seq}`, nome, fatias, ordem: 99, ativo: true, produtos: 0 }] }));
  },
  async alterarTamanho(id, m) {
    mudarEstrutura((e) => ({ ...e, tamanhos: e.tamanhos.map((t) => (t.id === id ? { ...t, ...m } : t)) }));
  },
  async criarComplemento(tipo, d) {
    mudarEstrutura((e) => ({ ...e, complementos: [...e.complementos, { id: `comp-${++seq}`, tipo, ...d, disponivel: true, ativo: true }] }));
  },
  async alterarComplemento(id, d) {
    mudarEstrutura((e) => ({ ...e, complementos: e.complementos.map((c) => (c.id === id ? { ...c, ...d } : c)) }));
  },
  async definirDisponivelComplemento(id, disponivel) {
    mudarEstrutura((e) => ({ ...e, complementos: e.complementos.map((c) => (c.id === id ? { ...c, disponivel } : c)) }));
  },
  async catalogo() {
    return comFotos(structuredClone(catalogo));
  },
  async definirDisponivel(id, disponivel) {
    mudar(id, (p) => ({ ...p, disponivel }));
  },
  async salvar(id, { categoriaId, ...dados }, precos) {
    if (categoriaId) {
      const p = catalogo.categorias.flatMap((c) => c.produtos).find((x) => x.id === id);
      if (p) catalogo = { ...catalogo, categorias: catalogo.categorias.map((c) => ({ ...c, produtos: c.id === categoriaId ? [...c.produtos.filter((x) => x.id !== id), p] : c.produtos.filter((x) => x.id !== id) })) };
    }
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
      vaiCozinha: n.vaiCozinha,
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
    return { id };
  },
};
