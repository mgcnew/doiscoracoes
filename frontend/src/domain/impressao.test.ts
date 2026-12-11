import { describe, expect, it } from 'vitest';
import { comandaHtml, cupomHtml, enderecoLegivel, type Cupom } from './impressao';

describe('impressão', () => {
  it('comanda de cancelamento avisa para não fazer e escapa o texto', () => {
    const html = comandaHtml('cancelamento', { numero: 1050, onde: 'Mesa 7', cliente: null, hora: '20h41', itens: [{ quantidade: 1, descricao: 'Pizza <G>', observacao: null }], observacao: null, aviso: 'Cancelado: cliente desistiu' });
    expect(html).toContain('CANCELAMENTO #1050');
    expect(html).toContain('NÃO FAZER');
    expect(html).toContain('Pizza &lt;G&gt;');
  });

  it('cupom diz que não é fiscal e mostra o CNPJ só quando há', () => {
    const base = { titulo: 'Mesa 7', tipo: 'Mesa', quando: '02/12 21h10', cliente: null, itens: [{ quantidade: 1, descricao: 'Coca', observacao: null, total: 1400 }], observacao: null, totais: [{ rotulo: 'Total', valor: 1400 }], pagamentos: [], aReceber: null };
    expect(cupomHtml({ ...base, restaurante: { nome: 'Dois Corações', cnpj: '', endereco: '', telefone: '' } })).not.toContain('CNPJ');
    const html = cupomHtml({ ...base, restaurante: { nome: 'Dois Corações', cnpj: '12.345.678/0001-90', endereco: '', telefone: '' } });
    expect(html).toContain('CNPJ 12.345.678/0001-90');
    expect(html).toContain('NÃO É DOCUMENTO FISCAL');
    expect(html).toContain('Obrigado pela preferência!');
  });

  it('cupom do delivery: cliente, observação em destaque, troco, a receber e QR do cardápio (INT-004)', () => {
    const c: Cupom = {
      restaurante: { nome: 'Dois Corações', cnpj: '', endereco: 'Rua do Restaurante, 1', telefone: '' },
      titulo: 'Pedido #1050',
      tipo: 'Delivery',
      quando: '10/12/2026 20:15',
      cliente: { nome: 'Luciana', telefone: '(35) 99812-4470', endereco: 'Rua A, 10' },
      itens: [{ quantidade: 1, descricao: 'Pizza G Calabresa', observacao: 'sem cebola', total: 5990 }],
      observacao: 'Interfone quebrado',
      totais: [
        { rotulo: 'Subtotal', valor: 5990 },
        { rotulo: 'Taxa de entrega', valor: 600 },
        { rotulo: 'Total', valor: 6590 },
      ],
      pagamentos: [{ rotulo: 'Dinheiro', valor: 1000, troco: 200 }],
      aReceber: { valor: 5590, combinado: 'Dinheiro, troco para 100,00', levarTroco: 4410 },
    };
    const html = cupomHtml(c, 'https://xn--restaurantepizzaria2coraes-fkc60b.com/cardapio');
    expect(html).toContain('Luciana');
    expect(html).toContain('<div class="destaque">Obs.: sem cebola</div>');
    expect(html).toContain('Obs. do pedido: Interfone quebrado');
    expect(html).toMatch(/Troco<\/span><span>2,00/);
    expect(html).toContain('A RECEBER NA ENTREGA');
    expect(html).toMatch(/Levar de troco<\/span><span>R\$\s44,10/);
    expect(html).toContain('<svg');
    expect(html).toContain('restaurantepizzaria2corações.com/cardapio');
  });

  it('comanda põe a observação do item e do pedido em destaque', () => {
    const html = comandaHtml('novo', { numero: 1, onde: 'Delivery', cliente: 'Ana', hora: '20h', itens: [{ quantidade: 1, descricao: 'Pizza', observacao: 'sem cebola' }], observacao: 'caprichar', aviso: null });
    expect(html).toContain('<div class="destaque">Obs.: sem cebola</div>');
    expect(html).toContain('<div class="destaque">Obs. do pedido: caprichar</div>');
  });

  it('endereço do cardápio legível, com o domínio acentuado', () => {
    expect(enderecoLegivel('https://xn--restaurantepizzaria2coraes-fkc60b.com/cardapio')).toBe('restaurantepizzaria2corações.com/cardapio');
    expect(enderecoLegivel('https://xn--mnchen-3ya.de/')).toBe('münchen.de');
    expect(enderecoLegivel('http://localhost:5173/cardapio')).toBe('localhost/cardapio');
  });
});
