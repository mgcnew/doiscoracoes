import type { ComprasService } from '../contracts/compras';
import { NOTA, NOTA_ITENS } from '@/mocks/compras';
import { mockFinanceiro } from './financeiro';

/** Na demonstração a nota é sempre a NF-e 4907 do design; o arquivo escolhido não é lido. */
export const mockCompras: ComprasService = {
  async notaEmConferencia() {
    return { ...NOTA, itens: NOTA_ITENS };
  },
  async lerXml() {
    return { ...NOTA, itens: NOTA_ITENS };
  },
  // A entrada no estoque só acontece com a API.
  async confirmarCompra(nota, conferencia) {
    for (const p of nota.parcelas) {
      await mockFinanceiro.novaConta({ fornecedor: nota.fornecedor, valor: p.valor, vencimento: p.data, parcelas: 1, repetirMensal: false, categoria: nota.categoria, linhaDigitavel: undefined });
    }
    return { pendencias: nota.itens.filter((i) => (conferencia.recebido[i.id] ?? i.qNota) < i.qNota).length };
  },
};
