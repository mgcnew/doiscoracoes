import { DIAS, type Configuracoes } from '@/domain/configuracoes';

/** Configurações mostradas no design. CNPJ e endereço ficam vazios: o dado real não foi informado. */
export const CONFIGURACOES: Configuracoes = {
  restaurante: { nome: 'Dois Corações Restaurante e Pizzaria', cnpj: '', telefone: '(35) 3221-4080', endereco: '' },
  turnos: [
    { id: 'almoco', titulo: 'Almoço, restaurante', destaque: 'Refeições em destaque', inicio: '11:00', fim: '15:00' },
    { id: 'noite', titulo: 'Noite, pizzaria', destaque: 'Pizzas em destaque', inicio: '18:00', fim: '23:30' },
  ],
  especiais: [{ data: '2026-12-25', turnos: [], motivo: 'Natal' }],
  horarios: Object.fromEntries(DIAS.map((d) => [d, { almoco: true, noite: d !== 'Segunda' }])) as Configuracoes['horarios'],
  entrega: { base: 8, kmBase: 3, porKm: 1.5, maxKm: 8, origem: '', cidades: [] },
  integracoes: { rota: false, whatsapp: false },
  servico: { percentual: 10, canais: ['salao'] },
  caixa: { limiteDespesa: 150, categorias: ['Gelo', 'Gás de cozinha', 'Hortifrúti', 'Embalagens', 'Limpeza'] },
  salao: { mesas: 12, motivosRecusa: ['Endereço fora da área de entrega', 'Item indisponível', 'Restaurante fechando'], atrasoCozinha: 12 },
  pagamento: { bandeirasVale: ['Alelo', 'Pluxee', 'Ticket', 'VR'] },
  estoque: { protecaoCardapio: true, avisoValidade: 3 },
  cardapio: { confirmarPedidos: true },
};
