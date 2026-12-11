import { describe, expect, it } from 'vitest';
import { paraOrder } from './pedidos';
import { catalogoPlano } from '@/domain/catalogo';
import { CATALOGO } from '@/mocks/produtos';
import { produtos } from './cardapio';

const agora = new Date().toISOString();
const base = {
  id: 'u1',
  numero: 1051,
  origem: 'equipe' as const,
  mesa: null,
  clienteNome: null,
  clienteTelefone: null,
  taxaEntrega: 0,
  taxaCalculada: 0,
  pago: 0,
  fiado: 0,
  entregador: null,
  criadoPor: 'Camila',
  motivoRecusa: null,
  motivoCancelamento: null,
  alteradoEm: null,
  criadoEm: agora,
  preparoEm: agora,
  prontoEm: null,
  saiuEm: null,
  itens: [{ id: 'i1', quantidade: 3, quantidadeCancelada: 1, descricao: 'Calabresa, Grande', unitario: 6490, desconto: 490, observacao: 'Sem cebola', total: 12000 }],
  eventos: [{ em: agora, evento: 'Recebido e enviado para preparo', autor: 'Camila' }],
};

describe('pedido da API no formato do Quadro', () => {
  it('mesa: número, onde, itens com o preço já com desconto e total em reais', () => {
    const o = paraOrder({ ...base, canal: 'salao', etapa: 'preparo', mesa: 7, total: 12000 });
    expect(o).toMatchObject({ id: 1051, tipo: 'mesa', onde: 'Mesa 7', mesa: 7, quem: 'Recebido por Camila', total: 120, pag: 'Paga ao fechar a mesa', tempo: 'agora' });
    // Das 3 unidades, 1 foi cancelada: a tela mostra só as 2 ativas.
    expect(o.itens[0]).toEqual({ q: 2, nome: 'Calabresa, Grande', obs: 'Sem cebola', preco: 60, status: 'cozinha', itemId: 'i1', cancelados: 1 });
  });

  it('delivery na rua: entregador e taxa', () => {
    const o = paraOrder({ ...base, canal: 'delivery', etapa: 'entrega', clienteNome: 'Luciana', taxaEntrega: 800, total: 12800, saiuEm: agora, entregador: { id: 'e1', nome: 'Marcos' } });
    expect(o).toMatchObject({ tipo: 'delivery', quem: 'Luciana, com Marcos', entregador: 'Marcos', entregadorId: 'e1', pag: 'A receber, taxa R$ 8,00' });
    expect(o.tempo).toMatch(/^saiu \d{2}h\d{2}$/);
  });

  it('retirada aparece como balcão no Quadro', () => {
    expect(paraOrder({ ...base, canal: 'balcao', etapa: 'preparo', total: 2800, pago: 1000 }).pag).toBe('Pago R$ 10,00, falta R$ 18,00');
    expect(paraOrder({ ...base, canal: 'balcao', etapa: 'preparo', total: 2800, pago: 2800 }).pag).toBe('Pago');
    // PED-003: o que falta no balcão e na retirada, com o fiado quitando.
    expect(paraOrder({ ...base, canal: 'balcao', etapa: 'pronto', total: 2800, pago: 1000 }).falta).toBe(1800);
    expect(paraOrder({ ...base, canal: 'retirada', etapa: 'pronto', total: 2800, pago: 0, fiado: 2800 })).toMatchObject({ falta: 0, pag: 'No fiado' });
    expect(paraOrder({ ...base, canal: 'salao', mesa: 4, etapa: 'pronto', total: 2800, pago: 0 }).falta).toBeUndefined();
    expect(paraOrder({ ...base, canal: 'retirada', etapa: 'pronto', clienteNome: 'Rodrigo', total: 0, prontoEm: agora })).toMatchObject({ tipo: 'balcao', onde: 'Retirada', quem: 'Rodrigo', tempo: 'pronto agora' });
  });
});

describe('catálogo único como lista do Novo pedido', () => {
  it('uma linha por pizza e tamanho, com o id que o backend entende', () => {
    const plano = catalogoPlano(CATALOGO);
    expect(plano.produtos.find((p) => p.id === 'calabresa|g')).toMatchObject({ cat: 'G', nome: 'Pizza G calabresa', preco: 64.9 });
    expect(plano.produtos.find((p) => p.id === 'calabresa|m')).toMatchObject({ cat: 'M' });
    expect(plano.produtos.find((p) => p.id === 'coca')).toMatchObject({ cat: 'B', preco: 14 });
    expect(plano.produtos.find((p) => p.id === 'atum|m')?.flag).toBe('indisp');
    expect(plano.produtos.find((p) => p.id === 'prato')?.cat).toBe('R');
  });

  it('marmita com tamanho entra direto, sem o Montar pizza; no cardápio, sem meio a meio (CAT-001)', () => {
    const plano = catalogoPlano(CATALOGO);
    expect(plano.produtos.find((p) => p.id === 'calabresa|g')?.montar).toBe(true);
    expect(plano.produtos.find((p) => p.id === 'marmita|ind')).toMatchObject({ cat: 'R', nome: 'Marmita de frango, Individual', preco: 22.9 });
    expect(plano.produtos.find((p) => p.id === 'marmita|ind')?.montar).toBeUndefined();
    const menu = produtos(CATALOGO);
    expect(menu.find((p) => p.id === 'marmita|ref')).toMatchObject({ grupo: 'marmita', tamanho: 'Reforçada', semMeioAMeio: true });
    expect(menu.find((p) => p.id === 'calabresa|g')?.semMeioAMeio).toBeUndefined();
  });
});
