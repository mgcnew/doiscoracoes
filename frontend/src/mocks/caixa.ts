/** Caixa do turno da noite de Rafael (Claude Design). */
import type { CaixaInfo, CaixaTurno, CashMove, Fechamento } from '@/domain/caixa';

export const CAIXA_MOVES: CashMove[] = [
  { hora: '17h48', kind: 'abertura', desc: 'Conferido por Rafael', valor: 200.0 },
  { hora: '18h35', kind: 'troco', desc: 'Moedas trazidas do cofre por Vanessa', valor: 50.0 },
  { hora: '19h10', kind: 'despesa', desc: 'Gelo, compras do dia a dia', valor: -80.0 },
  { hora: '19h52', kind: 'devolucao', desc: 'Marcos, pedido #1039, valor integral', valor: 95.9 },
  { hora: '20h05', kind: 'sangria', desc: 'Levada ao cofre por Vanessa', valor: -300.0 },
  { hora: 'até 20h40', kind: 'venda', desc: '14 pedidos pagos em dinheiro', valor: 412.5 },
];

export const CAIXA_OUTROS: CaixaInfo['outrasFormas'] = [
  { nome: 'Pix', valor: 986.4 },
  { nome: 'Cartão de crédito', valor: 534.2 },
  { nome: 'Cartão de débito', valor: 318.6 },
  { nome: 'Vale-refeição', valor: 0 },
];

export const CAIXA_HISTORICO: Fechamento[] = [
  { quando: 'Sáb 28/11, tarde', quem: 'Juliana, justificou', dif: -12.0 },
  { quando: 'Sex 27/11, noite', quem: 'Rafael', dif: 0 },
  { quando: 'Sex 27/11, tarde', quem: 'Juliana, não sabia o motivo', dif: 3.5 },
];

export const CAIXA_TURNO: CaixaTurno = {
  operador: 'Rafael',
  turno: 'noite',
  abertoAs: '17h48',
  fechaAs: '23h52',
  anterior: { quem: 'Juliana', turno: 'tarde', fechouAs: '15h22', deixou: 200 },
  contadoPadrao: '371,50',
};

export const CATEGORIAS_DESPESA = ['Compras do dia a dia', 'Gás', 'Manutenção', 'Limpeza', 'Embalagens', 'Outros'];

/** Valores pré-preenchidos de cada diálogo do caixa, como no design. */
export const CAIXA_SUGESTOES: CaixaInfo['sugestoes'] = {
  troco: { motivo: 'Cofre', valor: '50,00' },
  sangria: { motivo: 'Cofre, entregue a Vanessa', valor: '200,00' },
  despesa: { motivo: 'Gás de cozinha, botijão reserva', valor: '120,00' },
};
