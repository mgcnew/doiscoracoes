/**
 * Catálogo de demonstração no formato do backend: os mesmos produtos e preços de
 * `backend/src/cli/exemplo.ts` (design), em centavos.
 */
import type { Catalogo, Produto, Promocao, Tamanho, Turno } from '@/domain/produtos';

export const TAMANHOS: Tamanho[] = [
  { id: 'm', nome: 'Média', fatias: 6 },
  { id: 'g', nome: 'Grande', fatias: 8 },
  // CAT-001: os do almoço e as embalagens das bebidas.
  { id: 'ind', nome: 'Individual', fatias: null },
  { id: 'ref', nome: 'Reforçada', fatias: null },
  { id: 'lata', nome: 'Lata 350 ml', fatias: null },
  { id: 'g600', nome: 'Garrafa 600 ml', fatias: null },
  { id: 'g2l', nome: 'Garrafa 2 L', fatias: null },
];
const [M, G] = TAMANHOS as [Tamanho, Tamanho];

const pizza = (id: string, nome: string, descricao: string, media: number | null, grande: number | null, disponivel = true): Produto => ({
  id,
  nome,
  descricao,
  tipo: 'pizza',
  disponivel,
  controlaEstoque: false,
  turnos: ['noite'],
  variacoes: [
    ...(media === null ? [] : [{ id: `${id}-m`, tamanho: M, base: media, preco: media, promocao: null }]),
    ...(grande === null ? [] : [{ id: `${id}-g`, tamanho: G, base: grande, preco: grande, promocao: null }]),
  ],
});

const item = (id: string, nome: string, descricao: string, centavos: number, turnos: Turno[] = ['almoco', 'noite'], controlaEstoque = false): Produto => ({
  id,
  nome,
  descricao,
  tipo: 'item',
  vaiCozinha: !['coca', 'guarana', 'cerveja', 'suco'].includes(id),
  disponivel: true,
  controlaEstoque,
  turnos,
  variacoes: [{ id: `${id}-u`, tamanho: null, base: centavos, preco: centavos, promocao: null }],
});

export const CATALOGO: Catalogo = {
  canal: 'salao',
  tamanhos: TAMANHOS,
  categorias: [
    {
      id: 'pizzas',
      nome: 'Pizzas',
      tamanhos: ['m', 'g'],
      produtos: [
        pizza('calabresa', 'Calabresa', 'Calabresa fatiada, cebola e azeitona.', 4990, 6490),
        pizza('mussarela', 'Mussarela', 'Mussarela, tomate e orégano.', 4490, 5990),
        pizza('frango', 'Frango com catupiry', 'Frango desfiado e catupiry original.', 5490, 6990),
        pizza('marguerita', 'Marguerita', 'Mussarela, tomate e manjericão.', 5290, 6690),
        pizza('portuguesa', 'Portuguesa', 'Presunto, ovo, cebola, ervilha e mussarela.', null, 7290),
        pizza('quatro', 'Quatro queijos', 'Mussarela, provolone, parmesão e catupiry.', null, 7490),
        pizza('chocolate', 'Chocolate', 'Chocolate ao leite e granulado.', 4790, null),
        pizza('atum', 'Atum', 'Atum, cebola e mussarela.', 5490, null, false),
      ],
    },
    {
      id: 'bebidas',
      nome: 'Bebidas',
      tamanhos: ['lata', 'g600', 'g2l'],
      produtos: [
        item('coca', 'Coca-Cola 2 L', 'Gelada.', 1400, undefined, true),
        item('guarana', 'Guaraná 2 L', 'Gelado.', 1200, undefined, true),
        item('cerveja', 'Cerveja 600 ml', 'Gelada.', 1490, undefined, true),
        item('suco', 'Suco de laranja 500 ml', 'Natural, feito na hora.', 990),
      ],
    },
    {
      id: 'refeicoes',
      nome: 'Refeições',
      tamanhos: ['ind', 'ref'],
      produtos: [
        item('prato', 'Prato do dia', 'Arroz, feijão, salada e mistura do dia.', 2690, ['almoco']),
        item('marmitex', 'Marmitex grande', 'Arroz, feijão, farofa, salada e duas misturas.', 2490, ['almoco']),
        // CAT-001: marmita com os tamanhos do almoço, sem meio a meio.
        {
          id: 'marmita',
          nome: 'Marmita de frango',
          descricao: 'Arroz, feijão, frango grelhado e salada.',
          tipo: 'tamanhos',
          disponivel: true,
          controlaEstoque: false,
          turnos: ['almoco', 'noite'],
          variacoes: [
            { id: 'marmita-ind', tamanho: { id: 'ind', nome: 'Individual', fatias: null }, base: 2290, preco: 2290, promocao: null },
            { id: 'marmita-ref', tamanho: { id: 'ref', nome: 'Reforçada', fatias: null }, base: 2890, preco: 2890, promocao: null },
          ],
        },
      ],
    },
  ],
};

CATALOGO.complementos = [
  { id: 'catupiry', tipo: 'borda', nome: 'Borda de catupiry', disponivel: true, padrao: true, precos: [{ tamanhoId: 'm', centavos: 800 }, { tamanhoId: 'g', centavos: 1000 }], categorias: ['pizzas'] },
  { id: 'cheddar', tipo: 'borda', nome: 'Borda de cheddar', disponivel: true, precos: [{ tamanhoId: 'm', centavos: 800 }, { tamanhoId: 'g', centavos: 1000 }], categorias: ['pizzas'] },
  { id: 'bacon', tipo: 'adicional', nome: 'Bacon', disponivel: true, precos: [{ tamanhoId: null, centavos: 600 }], categorias: ['pizzas'] },
];

export const PROMOCOES: Promocao[] = [
  {
    id: 'p1',
    nome: 'Calabresa grande por R$ 54,90',
    tipo: 'preco_fixo',
    valor: 5490,
    inicio: '2026-11-23',
    fim: null,
    diasSemana: [],
    horaInicio: '18:00:00',
    horaFim: '23:30:00',
    canais: ['salao', 'balcao', 'retirada', 'delivery'],
    estado: 'ativa',
    situacao: 'ativa',
    alvos: [{ produtoId: 'calabresa', variacaoId: 'calabresa-g' }],
  },
  {
    id: 'p2',
    nome: 'Atum média pela metade',
    tipo: 'percentual',
    valor: 5000,
    inicio: '2026-11-04',
    fim: null,
    diasSemana: [],
    horaInicio: null,
    horaFim: null,
    canais: ['retirada', 'delivery'],
    estado: 'pausada',
    situacao: 'pausada',
    alvos: [{ produtoId: 'atum', variacaoId: null }],
  },
  {
    id: 'p3',
    nome: 'Dia dos Pais',
    tipo: 'percentual',
    valor: 1500,
    inicio: '2026-08-07',
    fim: '2026-08-09',
    diasSemana: [],
    horaInicio: null,
    horaFim: null,
    canais: ['salao', 'balcao', 'retirada', 'delivery'],
    estado: 'ativa',
    situacao: 'encerrada',
    alvos: [{ produtoId: 'portuguesa', variacaoId: null }],
  },
];
