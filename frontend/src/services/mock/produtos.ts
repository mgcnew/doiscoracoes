import { comFotos } from './fotos';
import type { ProdutosService } from '../contracts/produtos';
import type { Catalogo, EstruturaCatalogo, Produto } from '@/domain/produtos';
import { CATALOGO } from '@/mocks/produtos';
import { hojeSP } from '@/domain/fidelidade';

/** SIMULADO: guarda na memória da aba. O preço de promoção não é recalculado aqui. */
let catalogo: Catalogo = structuredClone(CATALOGO);
let seq = 0;
/** Estrutura simulada, montada do catálogo de exemplo na primeira vez. */
let estrutura: EstruturaCatalogo | null = null;
function estruturaAtual(): EstruturaCatalogo {
  estrutura ??= {
    categorias: catalogo.categorias.map((c, i) => ({ id: c.id, nome: c.nome, ordem: i, ativo: true, produtos: c.produtos.length, tamanhos: c.tamanhos ?? [] })),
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
    const id = `cat-${++seq}`;
    mudarEstrutura((e) => ({ ...e, categorias: [...e.categorias, { id, nome, ordem: 99, ativo: true, produtos: 0, tamanhos: [] }] }));
    catalogo = { ...catalogo, categorias: [...catalogo.categorias, { id, nome, tamanhos: [], produtos: [] }] };
  },
  async alterarCategoria(id, m) {
    mudarEstrutura((e) => ({ ...e, categorias: e.categorias.map((c) => (c.id === id ? { ...c, ...m } : c)) }));
  },
  async definirTamanhosDaCategoria(id, tamanhos) {
    const usados = catalogo.categorias.find((c) => c.id === id)?.produtos.flatMap((p) => p.variacoes.filter((v) => v.tamanho && !tamanhos.includes(v.tamanho.id)).map((v) => [p.nome, v.tamanho?.nome] as const));
    if (usados?.[0]) throw new Error(`${usados[0][0]} ainda tem preço em ${usados[0][1]}: tire o preço antes`);
    // Na ordem dos tamanhos, como no servidor.
    const ordenados = estruturaAtual().tamanhos.filter((t) => tamanhos.includes(t.id)).map((t) => t.id);
    mudarEstrutura((e) => ({ ...e, categorias: e.categorias.map((c) => (c.id === id ? { ...c, tamanhos: ordenados } : c)) }));
    catalogo = { ...catalogo, categorias: catalogo.categorias.map((c) => (c.id === id ? { ...c, tamanhos: ordenados } : c)) };
  },
  async criarTamanho(nome, fatias) {
    const id = `tam-${++seq}`;
    mudarEstrutura((e) => ({ ...e, tamanhos: [...e.tamanhos, { id, nome, fatias, ordem: 99, ativo: true, produtos: 0 }] }));
    catalogo = { ...catalogo, tamanhos: [...catalogo.tamanhos, { id, nome, fatias }] };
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
    const copia = structuredClone(catalogo);
    const hoje = new Date(hojeSP()).getUTCDay();
    for (const c of copia.categorias) for (const p of c.produtos) {
      p.foraDoDia = !!p.diasVenda && !p.diasVenda.includes(hoje);
      for (const v of p.variacoes) v.disponivel ??= true;
    }
    return comFotos(copia);
  },
  async definirDisponivel(id, disponivel, variacaoId) {
    if (variacaoId) return mudar(id, (p) => ({ ...p, variacoes: p.variacoes.map((v) => v.id === variacaoId ? { ...v, disponivel } : v) }));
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
        const v = p.variacoes.find((y) => (y.tamanho?.id ?? null) === x.tamanhoId && (y.sabor ?? "") === (x.sabor ?? ""));
        const tamanho = catalogo.tamanhos.find((t) => t.id === x.tamanhoId) ?? null;
        return { canaisVenda: x.canaisVenda ?? v?.canaisVenda, sabor: x.sabor, disponivel: v?.disponivel, id: v?.id ?? `${id}-${x.tamanhoId ?? 'u'}-${x.sabor ?? ''}`, tamanho, base: x.centavos, preco: x.centavos, promocao: null };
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
      diasVenda: n.diasVenda,
      variacoes: n.precos.map((x) => ({
        id: `${id}-${x.tamanhoId ?? 'u'}-${x.sabor ?? ''}`,
        canaisVenda: x.canaisVenda,
        sabor: x.sabor,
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
