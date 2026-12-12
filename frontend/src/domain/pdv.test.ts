import { describe, expect, it } from 'vitest';
import { caminhoNoPdv, inicioNoPdv } from './pdv';

describe('PDV da loja (INT-005 c)', () => {
  it('mostra pedidos, mesas e entregas; receber, caixa e gestão ficam no caixa', () => {
    for (const c of ['/pedidos', '/pedidos/novo', '/pedidos/historico', '/mesas', '/mesas/4', '/entregas']) expect(caminhoNoPdv(c)).toBe(true);
    for (const c of ['/pedidos/1052/pagamento', '/caixa', '/inicio', '/financeiro', '/relatorios', '/configuracoes', '/impressao', '/produtos', '/pedidosx']) expect(caminhoNoPdv(c)).toBe(false);
  });

  it('a tela inicial vira o quadro de pedidos quando a da pessoa não é operacional', () => {
    expect(inicioNoPdv('/caixa')).toBe('/pedidos');
    expect(inicioNoPdv('/inicio')).toBe('/pedidos');
    expect(inicioNoPdv('/mesas')).toBe('/mesas');
  });
});
