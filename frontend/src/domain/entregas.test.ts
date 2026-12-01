import { describe, expect, it } from 'vitest';
import { dinheiroPendente, situacaoAcerto, taxasDoDia, trocoParaLevar, type Delivery } from './entregas';
import { DELIVERIES, RIDERS } from '@/mocks/entregas';

const marcos = RIDERS[0]!;

describe('entregas e acerto', () => {
  it('motoboy devolve o valor integral (produtos + taxa)', () => {
    expect(dinheiroPendente('marcos', DELIVERIES)).toBe(214);
    expect(dinheiroPendente('diego', DELIVERIES)).toBe(0);
  });
  it('taxas do dia contam as entregas anteriores', () => {
    expect(taxasDoDia(marcos, DELIVERIES)).toBe(56);
  });
  it('acerto bloqueado enquanto há dinheiro com o motoboy', () => {
    expect(situacaoAcerto(marcos, DELIVERIES, false)).toBe('aguardando_devolucao');
    const devolvido: Delivery[] = DELIVERIES.map((d) => (d.rider === 'marcos' ? { ...d, status: 'devolvido' } : d));
    expect(situacaoAcerto(marcos, devolvido, false)).toBe('pronto');
    expect(situacaoAcerto(marcos, devolvido, true)).toBe('acertado');
  });
  it('troco a levar', () => {
    expect(trocoParaLevar(DELIVERIES[1]!)).toBe(24);
  });
});
