import { describe, expect, it } from 'vitest';
import { dividir, faltaReceber, podeRegistrar, troco } from './pagamento';
import { nextStep, type Order } from './pedidos';

const base: Order = { id: 1, stage: 'aguardando', tipo: 'delivery', onde: 'Delivery', quem: 'Luciana, pelo cardápio', hora: '', tempo: '', itens: [], pag: '', total: 10, timeline: [] };

describe('etapas do pedido', () => {
  it('segue aguardando → preparo → pronto → entrega', () => {
    expect(nextStep(base)?.patch.stage).toBe('preparo');
    expect(nextStep({ ...base, stage: 'preparo' })?.patch.stage).toBe('pronto');
    const s = nextStep({ ...base, stage: 'pronto' });
    expect(s?.patch.stage).toBe('entrega');
    expect(s?.label).toBe('Escolher entregador');
    expect(s?.patch.entregador).toBeUndefined();
  });
  it('mesa e balcão concluem ao ficar prontos', () => {
    expect(nextStep({ ...base, tipo: 'mesa', stage: 'pronto' })?.label).toBe('Servido na mesa');
    expect(nextStep({ ...base, tipo: 'balcao', stage: 'pronto' })?.label).toBe('Retirado pelo cliente');
    // PED-003: com valor em aberto, primeiro receber.
    expect(nextStep({ ...base, tipo: 'balcao', stage: 'pronto', falta: 1800 })).toMatchObject({ label: 'Receber pagamento', irPara: `/pedidos/${base.id}/pagamento` });
    expect(nextStep({ ...base, tipo: 'balcao', stage: 'pronto', falta: 0 })?.label).toBe('Retirado pelo cliente');
    // FIN-048: o delivery na rua conclui perguntando como o cliente pagou.
    expect(nextStep({ ...base, tipo: 'delivery', stage: 'entrega' })).toMatchObject({ label: 'Entregue', perguntar: 'entregue' });
    // INT-005 (c): no PDV da loja, o dinheiro fica com o caixa.
    expect(nextStep({ ...base, tipo: 'balcao', stage: 'pronto', falta: 1800 }, undefined, true)).toMatchObject({ label: 'Imprimir a conta', imprimirConta: true });
    expect(nextStep({ ...base, tipo: 'balcao', stage: 'pronto', falta: 0 }, undefined, true)?.label).toBe('Retirado pelo cliente');
    expect(nextStep({ ...base, tipo: 'delivery', stage: 'entrega' }, undefined, true)).toBeNull();
    expect(nextStep({ ...base, tipo: 'delivery', stage: 'pronto' }, undefined, true)?.patch.stage).toBe('entrega');
  });
});

describe('pagamento', () => {
  it('calcula o que falta e o troco', () => {
    expect(faltaReceber(146.5, [{ metodo: 'pix', valor: 80 }])).toBe(66.5);
    expect(troco('dinheiro', 66.5, 100)).toBe(33.5);
    expect(troco('pix', 66.5, 100)).toBe(0);
  });
  it('valida o registro', () => {
    expect(podeRegistrar(146.5, [{ metodo: 'pix', valor: 80 }], 'dinheiro', 70, 100)).toEqual({ ok: false, reason: 'maior_que_falta' });
    expect(podeRegistrar(146.5, [{ metodo: 'pix', valor: 80 }], 'dinheiro', 66.5, 50)).toEqual({ ok: false, reason: 'entregue_insuficiente' });
    expect(podeRegistrar(146.5, [{ metodo: 'pix', valor: 80 }], 'debito', 66.5, 0)).toEqual({ ok: true });
  });
  it('divide em partes iguais ajustando a última', () => {
    expect(dividir(146.5, 3)).toEqual([48.83, 48.83, 48.84]);
    expect(dividir(146.5, 3).reduce((a, b) => a + b, 0)).toBeCloseTo(146.5, 2);
  });
});
