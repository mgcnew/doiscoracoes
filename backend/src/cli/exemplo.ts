import { carregarAtor } from '../acesso/pessoas.ts';
import {
  criarCategoria,
  criarComplemento,
  criarProduto,
  criarPromocao,
  criarTamanho,
  definirDisponivel,
} from '../catalogo/catalogo.ts';
import { horaLocal } from '../catalogo/preco.ts';
import { loadConfig } from '../config.ts';
import { createDb } from '../db/index.ts';
import { migrateToLatest } from '../db/migrate.ts';

/**
 * Catálogo de EXEMPLO para o desenvolvimento e a homologação, com os produtos e preços do
 * design (Documento Mestre, seção 6: valores reais são cadastrados pelos proprietários).
 * Bordas e a promoção são valores inventados. Só roda com o catálogo vazio.
 * Uso: npm run exemplo   ·   No Docker: docker compose exec api node src/cli/exemplo.ts
 */
const db = createDb(loadConfig().DATABASE_URL);
try {
  await migrateToLatest(db);
  const dono = await db.selectFrom('pessoa').select('id').where('perfil', '=', 'proprietario').where('ativo', '=', true).executeTakeFirst();
  if (!dono) throw new Error('Rode a instalação antes (npm run instalar).');
  if (await db.selectFrom('produto').select('id').executeTakeFirst()) throw new Error('O catálogo já tem produtos; nada foi feito.');
  const ator = await carregarAtor(db, dono.id);

  const pizzas = await criarCategoria(db, ator, { nome: 'Pizzas', ordem: 1 });
  const bebidas = await criarCategoria(db, ator, { nome: 'Bebidas', ordem: 2 });
  const refeicoes = await criarCategoria(db, ator, { nome: 'Refeições', ordem: 3 });
  const m = await criarTamanho(db, ator, { nome: 'Média', fatias: 6, ordem: 1 });
  const g = await criarTamanho(db, ator, { nome: 'Grande', fatias: 8, ordem: 2 });

  const pizza = (nome: string, descricao: string, media: number | null, grande: number | null) =>
    criarProduto(db, ator, {
      categoriaId: pizzas.id,
      nome,
      descricao,
      tipo: 'pizza',
      turnos: ['noite'],
      precos: [
        ...(media === null ? [] : [{ tamanhoId: m.id, centavos: media }]),
        ...(grande === null ? [] : [{ tamanhoId: g.id, centavos: grande }]),
      ],
    });
  const item = (categoriaId: string, nome: string, descricao: string, centavos: number, extra: { turnos?: Array<'almoco' | 'noite'>; controlaEstoque?: boolean } = {}) =>
    criarProduto(db, ator, { categoriaId, nome, descricao, tipo: 'item', precos: [{ tamanhoId: null, centavos }], ...extra });

  const calabresa = await pizza('Calabresa', 'Calabresa fatiada, cebola e azeitona.', 4990, 6490);
  await pizza('Mussarela', 'Mussarela, tomate e orégano.', 4490, 5990);
  await pizza('Frango com catupiry', 'Frango desfiado e catupiry original.', 5490, 6990);
  await pizza('Marguerita', 'Mussarela, tomate e manjericão.', 5290, 6690);
  await pizza('Portuguesa', 'Presunto, ovo, cebola, ervilha e mussarela.', null, 7290);
  await pizza('Quatro queijos', 'Mussarela, provolone, parmesão e catupiry.', null, 7490);
  await pizza('Chocolate', 'Chocolate ao leite e granulado.', 4790, null);
  const atum = await pizza('Atum', 'Atum, cebola e mussarela.', 5490, null);
  await definirDisponivel(db, ator, atum.id, false);

  await item(bebidas.id, 'Coca-Cola 2 L', 'Gelada.', 1400, { controlaEstoque: true });
  await item(bebidas.id, 'Guaraná 2 L', 'Gelado.', 1200, { controlaEstoque: true });
  await item(bebidas.id, 'Cerveja 600 ml', 'Gelada.', 1490, { controlaEstoque: true });
  await item(bebidas.id, 'Suco de laranja 500 ml', 'Natural, feito na hora.', 990);
  await item(bebidas.id, 'Refrigerante lata', 'Gelado.', 600, { controlaEstoque: true });
  await item(bebidas.id, 'Água sem gás', '500 ml.', 400, { controlaEstoque: true });
  await item(refeicoes.id, 'Prato do dia', 'Arroz, feijão, salada e mistura do dia.', 2690, { turnos: ['almoco'] });
  await item(refeicoes.id, 'Marmitex grande', 'Arroz, feijão, farofa, salada e duas misturas.', 2490, { turnos: ['almoco'] });

  await criarComplemento(db, ator, { tipo: 'borda', nome: 'Borda de catupiry', categorias: [pizzas.id], precos: [{ tamanhoId: m.id, centavos: 800 }, { tamanhoId: g.id, centavos: 1000 }] });
  await criarComplemento(db, ator, { tipo: 'borda', nome: 'Borda de cheddar', categorias: [pizzas.id], precos: [{ tamanhoId: m.id, centavos: 800 }, { tamanhoId: g.id, centavos: 1000 }] });
  await criarComplemento(db, ator, { tipo: 'adicional', nome: 'Bacon', categorias: [pizzas.id], precos: [{ tamanhoId: null, centavos: 600 }] });

  const calabresaG = await db
    .selectFrom('variacao')
    .select('id')
    .where('produto_id', '=', calabresa.id)
    .where('tamanho_id', '=', g.id)
    .executeTakeFirstOrThrow();
  await criarPromocao(db, ator, {
    nome: 'Calabresa grande por R$ 54,90',
    descricao: 'Exemplo: só no horário da noite',
    tipo: 'preco_fixo',
    valor: 5490,
    inicio: horaLocal(new Date()).data,
    horaInicio: '18:00',
    horaFim: '23:30',
    canais: ['salao', 'balcao', 'retirada', 'delivery'],
    alvos: [{ produtoId: calabresa.id, variacaoId: calabresaG.id }],
  });

  console.log('Catálogo de exemplo criado: 3 categorias, 2 tamanhos, 16 produtos, 3 bordas e adicionais, 1 promoção.');
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
