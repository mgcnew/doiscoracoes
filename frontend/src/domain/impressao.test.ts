import { describe, expect, it } from 'vitest';
import { comandaHtml, cupomHtml } from './impressao';

describe('impressão', () => {
  it('comanda de cancelamento avisa para não fazer e escapa o texto', () => {
    const html = comandaHtml('cancelamento', { numero: 1050, onde: 'Mesa 7', cliente: null, hora: '20h41', itens: [{ quantidade: 1, descricao: 'Pizza <G>', observacao: null }], observacao: null, aviso: 'Cancelado: cliente desistiu' });
    expect(html).toContain('CANCELAMENTO #1050');
    expect(html).toContain('NÃO FAZER');
    expect(html).toContain('Pizza &lt;G&gt;');
  });

  it('cupom diz que não é fiscal e mostra o CNPJ só quando há', () => {
    const base = { titulo: 'Mesa 7', quando: '02/12 21h10', itens: [{ descricao: '1x Coca', total: 1400 }], totais: [{ rotulo: 'Total', valor: 1400 }], pagamentos: [] };
    expect(cupomHtml({ ...base, restaurante: { nome: 'Dois Corações', cnpj: '', endereco: '', telefone: '' } })).not.toContain('CNPJ');
    const html = cupomHtml({ ...base, restaurante: { nome: 'Dois Corações', cnpj: '12.345.678/0001-90', endereco: '', telefone: '' } });
    expect(html).toContain('CNPJ 12.345.678/0001-90');
    expect(html).toContain('NÃO É DOCUMENTO FISCAL');
  });
});
