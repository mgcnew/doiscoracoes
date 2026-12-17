import { marcaESabor } from '@/domain/marcas';
import { nomeComNumero, opcao, type CategoriaCatalogo, type Produto } from '@/domain/produtos';
import { combina } from '@/lib/busca';

export type LinhaProduto = Produto & {
  membros?: { produto: Produto; sabor: string }[];
  categoriaId: string;
};

// A linha é apenas um resumo. Edição e disponibilidade usam o produto de origem.
export function agruparProdutos(categoria: CategoriaCatalogo): LinhaProduto[] {
  const linhas = new Map<string, LinhaProduto>();
  for (const p of categoria.produtos) {
    const marca = p.tipo === 'tamanhos' && !p.variacoes.some((v) => v.sabor) ? marcaESabor(p.nome) : undefined;
    if (!marca) {
      linhas.set(p.id, { ...p, categoriaId: categoria.id });
      continue;
    }
    const id = 'marca:' + categoria.id + ':' + marca.nome;
    let grupo = linhas.get(id);
    if (!grupo) {
      grupo = { ...p, id, categoriaId: categoria.id, numero: null, nome: marca.nome, membros: [], variacoes: [], disponivel: false };
      linhas.set(id, grupo);
    }
    grupo.membros!.push({ produto: p, sabor: marca.sabor });
    grupo.descricao = grupo.membros!.map((m) => m.sabor).join(' · ');
    grupo.disponivel ||= p.disponivel;
    grupo.foto ??= p.foto;
    grupo.variacoes.push(...p.variacoes.map((v) => ({ ...v, sabor: marca.sabor, disponivel: p.disponivel && v.disponivel !== false })));
  }
  return [...linhas.values()];
}

export function corresponde(p: LinhaProduto, busca: string) {
  return (p.membros?.map((m) => m.produto) ?? [p]).some((produto) => {
    const texto = [nomeComNumero(produto), produto.descricao].join(' ');
    return combina(texto, busca) || produto.variacoes.some((v) => combina(texto + ' ' + opcao(v), busca));
  });
}
