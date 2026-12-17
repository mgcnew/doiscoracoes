import { expect, it } from 'vitest';
import type { Order } from '@/domain/pedidos';
import type { CatalogProduct } from '@/domain/catalogo';
import { atalhos, registrarRodada } from './rodadas';

const pedido = { id: 15, mesa: 7, tipo: 'mesa', itens: [{ nome: 'Suco', q: 2 }] } as Order;
const produtos: CatalogProduct[] = [
  { id: 'suco', nome: 'Suco', preco: 8, cat: 'B', flag: '' },
  { id: 'agua', nome: 'Água', preco: 5, cat: 'B', flag: '' },
];
const itens = [{ id: 'suco', q: 2 }];
const historico = registrarRodada([], pedido, itens);

it('repete só a rodada completa ainda disponível e da mesma mesa', () => {
  expect(atalhos(historico, produtos, pedido).repetir).toEqual(itens);
  expect(atalhos(historico, [], pedido).repetir).toEqual([]);
  expect(atalhos(historico, produtos, { ...pedido, mesa: 8 }).repetir).toEqual([]);
  expect(atalhos(historico, produtos, { ...pedido, id: 16 }).repetir).toEqual([]);
  expect(atalhos(historico, produtos, { ...pedido, itens: [{ nome: 'Suco', q: 2, cancelados: 1 }] }).repetir).toEqual([]);
  expect(atalhos(registrarRodada([], pedido, []), produtos, pedido).repetir).toEqual([]);
});

it('separa ordem recente da quantidade pedida', () => {
  const registros = registrarRodada(historico, { ...pedido, id: 16 }, [{ id: 'agua', q: 1 }]);
  expect(atalhos(registros, produtos).recentes).toEqual(['agua', 'suco']);
  expect(atalhos(registros, produtos).frequentes).toEqual(['suco', 'agua']);
});
