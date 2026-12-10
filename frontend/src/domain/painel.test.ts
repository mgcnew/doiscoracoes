import { describe, expect, it } from 'vitest';
import { avisoEscondido, barHeight, faltaCobrir, melhorBarra, recebimentosComPercentual, resultadoGerencial, ticketMedio } from './painel';
import type { Alert } from './painel';

describe('regras do painel', () => {
  it('ticket médio', () => {
    expect(ticketMedio({ faturamento: 4862.5, pedidos: 87 })).toBeCloseTo(55.89, 2);
    expect(ticketMedio({ faturamento: 10, pedidos: 0 })).toBe(0);
  });
  it('resultado gerencial', () => {
    expect(resultadoGerencial({ faturamento: 4862.5, despesas: 214 })).toBe(4648.5);
  });
  it('percentual por forma de pagamento', () => {
    const r = recebimentosComPercentual([
      { forma: 'Pix', valor: 1986 },
      { forma: 'Cartão de crédito', valor: 1120.4 },
      { forma: 'Cartão de débito', valor: 742.6 },
      { forma: 'Dinheiro', valor: 693.5 },
      { forma: 'Vale-refeição', valor: 128 },
    ]);
    expect(r.total).toBeCloseTo(4670.5, 2);
    expect(r.rows[0]?.pct).toBe(43);
  });
  it('falta cobrir nunca é negativo', () => {
    expect(faltaCobrir({ titulo: '', contasAPagar: 5378.55, saldoInformado: 3900, saldoInformadoPor: '', saldoInformadoEm: '' })).toBeCloseTo(1478.55, 2);
    expect(faltaCobrir({ titulo: '', contasAPagar: 100, saldoInformado: 300, saldoInformadoPor: '', saldoInformadoEm: '' })).toBe(0);
  });
  it('barras', () => {
    expect(barHeight(1523.2, 1523.2, 112)).toBe(112);
    expect(barHeight(1, 1523.2, 112)).toBe(4);
    expect(
      melhorBarra([
        { label: 'a', labelShort: 'a', value: 1, kind: 'value' },
        { label: 'b', labelShort: 'b', value: null, kind: 'future' },
        { label: 'c', labelShort: 'c', value: 3, kind: 'now' },
      ])?.label,
    ).toBe('c');
  });
});

import { totalContas } from './painel';
import { PAINEL } from '@/mocks/painel';
describe('contas a pagar do painel', () => {
  it('soma só as contas a vencer, como no design (R$ 9.878,55)', () => {
    // FIN-017, REL-006: as vencidas entram no total.
    expect(totalContas(PAINEL.bills.groups)).toBeCloseTo(9878.55 + 640, 2);
  });
});

describe('avisos escondidos no sino (AVI-002)', () => {
  const conta: Alert = { tipo: 'contas', itens: ['a', 'b'], title: '2 contas vencidas', text: '', textShort: '', action: '', to: '/', icon: 'alerta', tone: 'danger' };
  const agora = Date.parse('2026-12-10T20:00:00Z');
  it('limpo some até entrar um item novo; resolvido não faz voltar', () => {
    const ocultos = [{ tipo: 'contas', itens: ['a', 'b'], ate: null }];
    expect(avisoEscondido({ ...conta }, ocultos, agora)).toBe(true);
    expect(avisoEscondido({ ...conta, itens: ['b'] }, ocultos, agora)).toBe(true);
    expect(avisoEscondido({ ...conta, itens: ['b', 'c'] }, ocultos, agora)).toBe(false);
    expect(avisoEscondido({ ...conta, tipo: 'estoque' }, ocultos, agora)).toBe(false);
  });
  it('adiado volta na hora marcada', () => {
    const ocultos = [{ tipo: 'contas', itens: ['a', 'b'], ate: '2026-12-10T21:00:00Z' }];
    expect(avisoEscondido({ ...conta }, ocultos, agora)).toBe(true);
    expect(avisoEscondido({ ...conta }, ocultos, Date.parse('2026-12-10T21:00:01Z'))).toBe(false);
  });
});
