import { DIAS, type Configuracoes } from '@/domain/configuracoes';

/** Configurações mostradas no design. CNPJ e endereço são marcadores: o dado real não foi informado. */
export const CONFIGURACOES: Configuracoes = {
  restaurante: { nome: 'Dois Corações Restaurante e Pizzaria', cnpj: '', telefone: '(35) 3221-4080', endereco: '' },
  turnos: [
    { titulo: 'Almoço, restaurante', horario: '11h às 15h', destaque: 'Refeições em destaque' },
    { titulo: 'Noite, pizzaria', horario: '18h às 23h30', destaque: 'Pizzas em destaque' },
  ],
  horarios: Object.fromEntries(DIAS.map((d) => [d, { almoco: true, noite: d !== 'Segunda' }])) as Configuracoes['horarios'],
  taxasEntrega: [
    { faixa: 'Até 2 km', valor: 6 },
    { faixa: 'De 2 a 4 km', valor: 8 },
    { faixa: 'De 4 a 6 km', valor: 10 },
    { faixa: 'De 6 a 8 km', valor: 12 },
  ],
  caixa: { fundoFixo: 200, limiteDespesa: 150, categorias: ['Gelo', 'Gás de cozinha', 'Hortifrúti', 'Embalagens', 'Limpeza'] },
  impressoras: [
    { nome: 'Impressora da cozinha', uso: 'Comandas dos pedidos confirmados', ok: true, situacao: 'Conectada' },
    { nome: 'Impressora do balcão', uso: 'Cupom do cliente e resumo do caixa', ok: false, situacao: 'Sem papel' },
  ],
  cardapio: { confirmarPedidos: true },
};
