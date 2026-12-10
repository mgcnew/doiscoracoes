import type { Kysely } from 'kysely';
import type { Ator } from '../acesso/permissoes.ts';
import { registrarAuditoria } from '../auditoria.ts';
import type { Database } from '../db/schema.ts';
import { ErroDeRegra } from '../erros.ts';
import { alterarProduto, criarComplemento, criarProduto } from './catalogo.ts';
import { alterarComplemento } from './estrutura.ts';

/**
 * CAR-006 (e): cardápio noturno de pizzas da lista do proprietário (10/12/2026). Número, sabor,
 * descrição e preços em centavos: Tradicional (o "Grande" da lista) e Broto. 01–56 salgadas,
 * 57–65 doces. Rodar de novo não duplica: acha pelo número, ou pelo nome na mesma categoria.
 */
export const PIZZAS_NOTURNO: Array<[numero: number, nome: string, descricao: string, tradicional: number, broto: number]> = [
  [1, 'À Moda', 'Calabresa, presunto, salame e mussarela', 4600, 3200],
  [2, 'À Moda da Casa', 'Frango, bacon, mussarela, presunto e catupiry', 4900, 3500],
  [3, 'Alho e Óleo', 'Alho frito coberto com mussarela', 4000, 2600],
  [4, 'Americana', 'Presunto, calabresa, champignon, mussarela, cebola, frango e catupiry', 4900, 3500],
  [5, 'Aliche', 'Aliche, rodelas de tomate e parmesão', 4500, 3100],
  [6, 'Atum', 'Atum, cebola e azeitonas', 4600, 3200],
  [7, 'Atumpiry', 'Atum e catupiry', 4400, 3000],
  [8, 'Atumrela', 'Atum e mussarela', 4800, 3400],
  [9, 'Aeromoça', 'Mussarela, frango, bacon, catupiry e azeitonas', 4900, 3500],
  [10, 'A Sua Escolha', 'Escolha até 5 ingredientes', 5900, 4500],
  [11, 'À Moda do Pizzaiolo', 'Calabresa, tomate, cebola, frango e mussarela', 4800, 3400],
  [12, 'Bacon', 'Bacon e mussarela', 4400, 3000],
  [13, 'Baiana', 'Calabresa, ovos, pimenta e cebola', 3900, 2500],
  [14, 'Bauru', 'Presunto, fatias de tomate e mussarela', 4000, 2600],
  [15, 'Brócolis', 'Brócolis, tomate e mussarela', 4500, 3100],
  [16, 'Caipira', 'Frango, milho e catupiry', 4800, 3400],
  [17, 'Caipira Especial', 'Frango, milho, ervilha e catupiry', 4800, 3400],
  [18, 'Caipira II', 'Frango, milho e cheddar', 4900, 3500],
  [19, 'Calabresa', 'Calabresa, cebola e azeitonas', 3800, 2500],
  [20, 'Calabria', 'Calabresa, ovos e catupiry', 4200, 2800],
  [21, 'Catupiry', 'Catupiry e azeitonas', 3900, 2500],
  [22, 'Calamussa', 'Calabresa e mussarela', 4400, 3000],
  [23, 'Calzone', 'Frango, catupiry e presunto', 4700, 3300],
  [24, 'Calatum', 'Calabresa, atum, milho, cebola e azeitonas', 4600, 3200],
  [25, 'Carne Seca', 'Carne seca, cebola, mussarela e azeitonas', 5800, 4400],
  [26, 'Champignon', 'Champignon e mussarela', 4500, 3100],
  [27, 'Cinco Queijos', 'Parmesão, mussarela, catupiry, provolone e cheddar', 5000, 3600],
  [28, 'Siciliana', 'Champignon, mussarela e bacon', 4700, 3300],
  [29, 'Carioca', 'Atum, calabresa e palmito', 4600, 3200],
  [30, 'Dois Queijos', 'Mussarela e catupiry', 4400, 3000],
  [31, 'Dois Queijos II', 'Mussarela e cheddar', 4500, 3100],
  [32, 'Jardineira', 'Escarola, tomate, aliche e mussarela', 4500, 3100],
  [33, 'Lombo', 'Lombo, cebola e mussarela', 4400, 3000],
  [34, 'Lombo II', 'Lombo, cebola e catupiry', 4400, 3000],
  [35, 'Marguerita', 'Mussarela, tomate e manjericão', 4400, 3000],
  [36, 'Milho Verde', 'Milho verde e mussarela', 4300, 2900],
  [37, 'Milho Verde II', 'Milho verde e catupiry', 4300, 2900],
  [38, 'Mussarela', 'Mussarela, tomate e azeitonas', 3800, 2500],
  [39, 'Namorado', 'Palmito, ervilha, azeitonas e catupiry', 3900, 2500],
  [40, 'Napolitana', 'Mussarela, tomate e parmesão', 4100, 2700],
  [41, 'Palmito', 'Palmito, azeitonas e mussarela', 4400, 3000],
  [42, 'Portuguesa', 'Presunto, ovos, cebola e mussarela', 4500, 3100],
  [43, 'Portuguesa Especial', 'Presunto, ovos, ervilha, palmito e catupiry', 4700, 3300],
  [44, 'Quatro Queijos', 'Parmesão, mussarela, catupiry e provolone', 4700, 3300],
  [45, 'Romana', 'Mussarela, tomate, aliche, parmesão e azeitonas', 4500, 3100],
  [46, 'Romanesca', 'Champignon, bacon, presunto, ovos e catupiry', 4700, 3300],
  [47, 'Salame', 'Salame, cebola, mussarela, orégano e azeitonas', 4900, 3500],
  [48, 'Camarão', 'Camarão temperado, mussarela ou catupiry', 6200, 4800],
  [49, 'Tarantela', 'Salame, champignon, palmito, catupiry e azeitonas', 5000, 3600],
  [50, 'Três Queijos', 'Mussarela, provolone e catupiry', 4700, 3300],
  [51, 'Vegetariana', 'Escarola, palmito, ervilha, milho, cebola e mussarela', 4400, 3000],
  [52, 'X Tudo', 'Todos os sabores a sua escolha', 6400, 5000],
  [53, 'Frango', 'Frango e catupiry', 4700, 3300],
  [54, 'Franguela', 'Frango e mussarela', 4900, 3500],
  [55, 'Cheddarbresa', 'Calabresa com cheddar', 4200, 3200],
  [56, 'Crocante', 'Frango, mussarela e batata palha', 4900, 3900],
  [57, 'Banana', 'Banana, canela, açúcar e leite condensado', 4900, 3900],
  [58, 'Brigadeiro', 'Chocolate granulado e cereja', 4600, 3200],
  [59, 'Romeu e Julieta', 'Goiabada coberta com mussarela e leite condensado', 4700, 3300],
  [60, 'Chocolate com Morango', 'Chocolate com pedaços de morango', 4900, 3500],
  [61, 'Prestígio', 'Chocolate, coco ralado', 4400, 3000],
  [62, "MM'S", "Chocolate com MM'S e cereja", 4900, 3500],
  [63, 'Banachoco', 'Chocolate com banana', 4900, 3900],
  [64, 'Sensação Premium', 'Chocolate branco e preto com uva sem semente e morango', 4900, 3900],
  [65, 'Chocouva', 'Chocolate preto com uva', 4900, 3900],
];

/** Bordas na ordem da lista; mesmo preço nos dois tamanhos (CAR-006 c, d). */
export const BORDAS_NOTURNO: Array<{ nome: string; centavos: number; categoria: 'salgadas' | 'doces'; padrao?: boolean }> = [
  { nome: 'Catupiry', centavos: 0, categoria: 'salgadas', padrao: true },
  { nome: 'Chocolate branco e preto', centavos: 1000, categoria: 'doces' },
  { nome: 'Goiabada', centavos: 1000, categoria: 'doces' },
  { nome: 'Cheddar', centavos: 700, categoria: 'salgadas' },
  { nome: 'Mussarela', centavos: 1200, categoria: 'salgadas' },
];

/** Pizzas de teste da homologação, desativadas na carga (os pedidos antigos continuam com elas). */
const TESTES = ['Pizza mussarela', 'Pizza calabresa'];

const chave = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export interface Resumo {
  criadas: number;
  atualizadas: number;
  desativadas: string[];
  bordasCriadas: number;
  bordasAtualizadas: number;
}

export async function carregarCardapioNoturno(db: Kysely<Database>, ator: Ator): Promise<Resumo> {
  const resumo: Resumo = { criadas: 0, atualizadas: 0, desativadas: [], bordasCriadas: 0, bordasAtualizadas: 0 };
  const categorias = await db.selectFrom('categoria').select(['id', 'nome']).where('ativo', '=', true).execute();
  const achar = (re: RegExp) => categorias.find((c) => re.test(chave(c.nome)))?.id;
  const salgadas = achar(/pizzas? salgadas?/);
  const doces = achar(/pizzas? doces?/);
  if (!salgadas || !doces) throw new ErroDeRegra('sem_categoria', 'Cadastre as categorias de pizzas salgadas e doces antes');
  const tamanhos = await db.selectFrom('tamanho').select(['id', 'nome']).where('ativo', '=', true).execute();
  const tradicional = tamanhos.find((t) => chave(t.nome) === 'tradicional')?.id;
  const broto = tamanhos.find((t) => chave(t.nome) === 'broto')?.id;
  if (!tradicional || !broto) throw new ErroDeRegra('sem_tamanho', 'Cadastre os tamanhos Tradicional e Broto antes');

  // Testes saem primeiro, para não ocuparem nome nem número.
  const testes = await db.selectFrom('produto').select(['id', 'nome']).where('ativo', '=', true).where('nome', 'in', TESTES).execute();
  for (const t of testes) {
    await db.updateTable('produto').set({ ativo: false, atualizado_em: new Date() }).where('id', '=', t.id).execute();
    await registrarAuditoria(db, { autor_id: ator.id, acao: 'produto.desativar', entidade: 'produto', entidade_id: t.id, depois: { ativo: false, motivo: 'pizza de teste (CAR-006)' } });
    resumo.desativadas.push(t.nome);
  }

  const ativos = await db.selectFrom('produto').select(['id', 'nome', 'numero', 'categoria_id']).where('ativo', '=', true).execute();
  for (const [numero, nome, descricao, centavosTradicional, centavosBroto] of PIZZAS_NOTURNO) {
    const categoriaId = numero <= 56 ? salgadas : doces;
    const dados = {
      categoriaId,
      nome,
      descricao,
      tipo: 'pizza' as const,
      turnos: ['noite' as const],
      numero,
      ordem: numero,
      precos: [
        { tamanhoId: tradicional, centavos: centavosTradicional },
        { tamanhoId: broto, centavos: centavosBroto },
      ],
    };
    const existente = ativos.find((p) => p.numero === numero) ?? ativos.find((p) => p.categoria_id === categoriaId && chave(p.nome) === chave(nome));
    if (existente) {
      await alterarProduto(db, ator, existente.id, dados);
      resumo.atualizadas += 1;
    } else {
      await criarProduto(db, ator, dados);
      resumo.criadas += 1;
    }
  }

  const complementos = await db.selectFrom('complemento').select(['id', 'nome']).where('tipo', '=', 'borda').execute();
  for (const [i, b] of BORDAS_NOTURNO.entries()) {
    const d = { nome: b.nome, padrao: !!b.padrao, precos: [{ tamanhoId: null, centavos: b.centavos }], categorias: [b.categoria === 'salgadas' ? salgadas : doces] };
    const existente = complementos.find((c) => chave(c.nome) === chave(b.nome));
    let id = existente?.id;
    if (existente) {
      await alterarComplemento(db, ator, existente.id, { ...d, ativo: true });
      resumo.bordasAtualizadas += 1;
    } else {
      id = (await criarComplemento(db, ator, { tipo: 'borda', ...d })).id;
      resumo.bordasCriadas += 1;
    }
    // Na ordem da lista, antes de qualquer outra borda.
    await db.updateTable('complemento').set({ ordem: i + 1 }).where('id', '=', id ?? '').execute();
  }
  return resumo;
}
