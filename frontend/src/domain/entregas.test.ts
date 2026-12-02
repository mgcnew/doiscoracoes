import { describe, expect, it } from 'vitest';
import { iniciais, situacao, type Entregador } from './entregas';
import { ENTREGADORES } from '@/mocks/entregas';

const base = ENTREGADORES[0]!;
const com = (p: Partial<Entregador>): Entregador => ({ ...base, ...p });

describe('entregas e acerto', () => {
  it('situação: rua, devolução, remuneração e em dia', () => {
    const rua = base.periodo!.entregas[0]!;
    expect(situacao(com({ naRua: [rua] }))).toBe('na_rua');
    expect(situacao(com({ naRua: [], pendenteTotal: 4700 }))).toBe('deve');
    // Remuneração a pagar não se compensa com o que ele deve: só aparece depois da devolução.
    expect(situacao(com({ naRua: [], pendenteTotal: 0 }))).toBe('a_pagar');
    expect(situacao(com({ naRua: [], pendenteTotal: 0, periodo: null }))).toBe('sem_periodo');
  });
  it('iniciais do avatar', () => {
    expect(iniciais('Marcos')).toBe('MA');
    expect(iniciais('Ana Paula')).toBe('AP');
  });
});
