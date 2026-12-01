import type { ComprasService } from '../contracts/compras';
import { NOTA, NOTA_ITENS } from '@/mocks/compras';
import { mockFinanceiro } from './financeiro';

export const mockCompras: ComprasService = {
  async notaEmConferencia() {
    return { ...NOTA, itens: NOTA_ITENS };
  },
  // SIMULADO: a entrada no estoque ainda não acontece (PENDÊNCIAS, P1: XML da NF-e e entrada no estoque).
  async confirmarCompra(nota, parcelaIds) {
    for (const p of nota.parcelas.filter((x) => parcelaIds.includes(x.id))) {
      await mockFinanceiro.novaConta({ fornecedor: nota.fornecedor, valor: p.valor, vencimento: p.data, parcelas: 1, repetirMensal: false, categoria: nota.categoria, linhaDigitavel: undefined });
    }
  },
};
