import { opcao, referencia } from '@/domain/produtos';
/** Catálogo usado no pedido do salão e do balcão (Novo pedido, Mesas). */
import type { Catalogo as CatalogoCompleto } from './produtos';

export type CatalogFlag = '' | 'indisp' | 'horario' | 'baixo';
export type CatalogCat = 'G' | 'M' | 'B' | 'R';

export interface CatalogProduct {
  canaisVenda?: import('./produtos').CanalVenda[];
  id: string;
  cat: CatalogCat;
  nome: string;
  /** Ingredientes, como no cardápio do cliente. */
  desc?: string;
  preco: number;
  flag: CatalogFlag;
  /** Produto de um turno só (horário por produto). */
  soNo?: 'almoco' | 'noite';
  /** Comida por peso: `preco` é o do quilo e o peso é digitado ao lançar. */
  porPeso?: boolean;
  /** FOT-001: miniatura no botão do produto. */
  foto?: string;
  /** Novo pedido em lista: uma linha por sabor, com os tamanhos como botões, nas categorias reais. */
  produtoId?: string;
  categoriaId?: string;
  categoriaNome?: string;
  /** Nome do sabor como no cardápio ("19 · Calabresa"), sem o tamanho. */
  sabor?: string;
  tamanho?: string;
  variacaoId?: string;
  /** Pizza: abre o Montar pizza (meio a meio, borda). Marmita e bebida com tamanho entram direto (CAT-001). */
  montar?: boolean;
}

export interface Catalogo {
  produtos: CatalogProduct[];
  categorias: Array<{ id: CatalogCat; label: string }>;
}

/**
 * O catálogo único em forma de lista simples, como o Novo pedido e as Mesas desenham: uma
 * linha por pizza e tamanho, com id "produtoId|tamanhoId". Meio a meio e bordas: `MontarItem`.
 */
export function catalogoPlano(c: CatalogoCompleto, turnoAgora: 'almoco' | 'noite' | null = null): Catalogo {
  const produtos: CatalogProduct[] = [];
  for (const cat of c.categorias) {
    for (const p of cat.produtos) {
      if (p.foraDoDia) continue;
      for (const v of p.variacoes) {
        const pizza = p.tipo === 'pizza' && !!v.tamanho;
        const grupo: CatalogCat = pizza ? (/m[eé]dia/i.test(v.tamanho?.nome ?? '') ? 'M' : 'G') : /bebida/i.test(cat.nome) && p.tipo !== 'peso' ? 'B' : 'R';
        produtos.push({
          canaisVenda: v.canaisVenda,
          id: referencia(p, v),
          cat: grupo,
          nome: pizza ? `Pizza ${v.tamanho?.nome === 'Média' ? 'M' : v.tamanho?.nome === 'Grande' ? 'G' : v.tamanho?.nome} ${p.nome.toLowerCase()}` : [p.nome, opcao(v)].filter(Boolean).join(', '),
          ...(pizza && { montar: true }),
          ...(p.descricao && { desc: p.descricao }),
          produtoId: p.id,
          categoriaId: cat.id,
          categoriaNome: cat.nome,
          sabor: p.nome,
          ...(opcao(v) && { tamanho: opcao(v), variacaoId: v.id }),
          preco: v.preco / 100,
          // Fora do turno do produto: marcado, mas a equipe vende (decisão de 03/12/2026).
          flag: !p.disponivel || v.disponivel === false ? 'indisp' : turnoAgora && !p.turnos.includes(turnoAgora) ? 'horario' : '',
          ...(p.turnos.length === 1 && { soNo: p.turnos[0] }),
          ...(p.tipo === 'peso' && { porPeso: true }),
          ...(p.foto && { foto: p.foto }),
        });
      }
    }
  }
  return {
    produtos,
    categorias: [
      { id: 'G', label: 'Pizzas grandes' },
      { id: 'M', label: 'Pizzas médias' },
      { id: 'B', label: 'Bebidas' },
      { id: 'R', label: 'Refeições' },
    ],
  };
}

