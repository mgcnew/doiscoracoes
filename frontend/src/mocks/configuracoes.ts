import { DIAS, type Configuracoes } from '@/domain/configuracoes';

/** Configurações mostradas no design. CNPJ e endereço são marcadores: o dado real não foi informado. */
export const CONFIGURACOES: Configuracoes = {
  restaurante: { nome: 'Dois Corações Restaurante e Pizzaria', cnpj: '', telefone: '(35) 3221-4080', endereco: '' },
  turnos: [
    { titulo: 'Almoço, restaurante', horario: '11h às 15h', destaque: 'Refeições em destaque' },
    { titulo: 'Noite, pizzaria', horario: '18h às 23h30', destaque: 'Pizzas em destaque' },
  ],
  horarios: Object.fromEntries(DIAS.map((d) => [d, { almoco: true, noite: d !== 'Segunda' }])) as Configuracoes['horarios'],
  entrega: { base: 8, kmBase: 3, porKm: 1.5, maxKm: 8, origem: '' },
  integracoes: { rota: false, whatsapp: false },
  caixa: { fundoFixo: 200, limiteDespesa: 150, categorias: ['Gelo', 'Gás de cozinha', 'Hortifrúti', 'Embalagens', 'Limpeza'] },
  impressoras: [
    { nome: 'Impressora da cozinha', uso: 'Comandas dos pedidos confirmados', ok: true, situacao: 'Conectada' },
    { nome: 'Impressora do balcão', uso: 'Cupom do cliente e resumo do caixa', ok: false, situacao: 'Sem papel' },
  ],
  cardapio: { confirmarPedidos: true },
};
