import type { NotaFiscal, NoteItem } from '@/domain/compras';

export const NOTA: Omit<NotaFiscal, 'itens'> = {
  numero: '4907',
  fornecedor: 'Distribuidora Serra Bebidas',
  emitida: '28/11/2026',
  chegou: '16h12',
  parcelas: [
    { id: 'p1', label: 'Parcela 1 de 2', venc: 'segunda, 14/12', data: '14/12/2026', valor: 1106.4 },
    { id: 'p2', label: 'Parcela 2 de 2', venc: 'segunda, 28/12', data: '28/12/2026', valor: 1106.4 },
  ],
  categoria: 'Bebidas',
};

export const NOTA_ITENS: NoteItem[] = [
  { id: 'a', nome: 'Refrigerante cola 2 L', unidade: '8 fardos de 6, R$ 7,20 cada', qNota: 48, preco: 7.2, vinculo: 'Coca-Cola 2 L', estoqueAtual: 6 },
  { id: 'b', nome: 'Refrigerante guaraná 2 L', unidade: '6 fardos de 6, R$ 5,90 cada', qNota: 36, preco: 5.9, vinculo: 'Guaraná 2 L', estoqueAtual: 14 },
  { id: 'c', nome: 'Refrigerante lata 350 ml', unidade: '10 fardos de 12, R$ 2,85 cada', qNota: 120, preco: 2.85, vinculo: 'Refrigerante lata', estoqueAtual: 22 },
  { id: 'd', nome: 'Cerveja 600 ml', unidade: '4 caixas de 24, R$ 6,40 cada', qNota: 96, preco: 6.4, vinculo: 'Cerveja 600 ml', estoqueAtual: 31, recebidoInicial: 90 },
  { id: 'e', nome: 'Água mineral sem gás 500 ml', unidade: '4 fardos de 12, R$ 1,15 cada', qNota: 48, preco: 1.15, vinculo: 'Água sem gás', estoqueAtual: 17 },
  { id: 'f', nome: 'Suco de laranja 1 L', unidade: '24 unidades, R$ 9,80 cada', qNota: 24, preco: 9.8, vinculo: '', estoqueAtual: 0 },
  { id: 'g', nome: 'Energético 250 ml', unidade: '2 caixas de 24, R$ 8,50 cada', qNota: 48, preco: 8.5, vinculo: 'Energético lata', estoqueAtual: 9 },
];
