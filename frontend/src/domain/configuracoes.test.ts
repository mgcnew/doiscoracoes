import { describe, expect, it } from 'vitest';
import { CONFIGURACOES } from '@/mocks/configuracoes';
import { alterada, converter, faixaDaDistancia, numero, podeAlterar, quilometros, rascunhoDe, secaoPorId } from './configuracoes';

describe('quem altera cada seção (D-06, CFG-001)', () => {
  const dono = { proprietario: true, diaADia: false };
  const diaADia = { proprietario: false, diaADia: true };
  const ninguem = { proprietario: false, diaADia: false };

  it('o dia a dia abre horários, cardápio e mesas; o sensível fica com os proprietários', () => {
    expect(podeAlterar(secaoPorId('horarios'), diaADia)).toBe(true);
    expect(podeAlterar(secaoPorId('salao'), diaADia)).toBe(true);
    expect(podeAlterar(secaoPorId('servico'), diaADia)).toBe(false);
    expect(podeAlterar(secaoPorId('caixa'), diaADia)).toBe(false);
    expect(podeAlterar(secaoPorId('servico'), dono)).toBe(true);
    expect(podeAlterar(secaoPorId('horarios'), ninguem)).toBe(false);
    expect(secaoPorId('impressao').quem).toBe('aparelho');
    expect(podeAlterar(secaoPorId('impressao'), dono)).toBe(true);
  });
});

describe('rascunho das configurações', () => {
  it('lê números como a pessoa digita', () => {
    expect(numero('8,50')).toBe(8.5);
    expect(numero('R$ 1.234,50')).toBe(1234.5);
    expect(numero('')).toBeNull();
    expect(numero('abc')).toBeNull();
  });

  it('marca só a seção alterada', () => {
    const r = rascunhoDe(CONFIGURACOES);
    expect(alterada('entrega', r, CONFIGURACOES)).toBe(false);
    r.entrega.faixas[0]!.taxa = '9,00';
    expect(alterada('entrega', r, CONFIGURACOES)).toBe(true);
    expect(alterada('caixa', r, CONFIGURACOES)).toBe(false);
  });

  it('faixas de entrega: km fracionado, ordem, linhas em branco e erros', () => {
    expect(quilometros('1,5')).toBe(1.5);
    expect(quilometros(' 6.5 ')).toBe(6.5);
    expect(quilometros('2,125')).toBe(2.125);
    expect(quilometros('2,1234')).toBeNull();
    expect(quilometros('-1')).toBeNull();
    expect(quilometros('abc')).toBeNull();
    const r = rascunhoDe(CONFIGURACOES);
    r.entrega.faixas = [{ ateKm: '2', taxa: '6,00' }, { ateKm: '1.5', taxa: '5,00' }, { ateKm: '', taxa: '' }, { ateKm: '2,5', taxa: '7,00' }];
    const ok = converter('entrega', r);
    expect(ok).toMatchObject({ ok: true, valor: { faixas: [{ ateKm: 1.5, taxa: 5 }, { ateKm: 2, taxa: 6 }, { ateKm: 2.5, taxa: 7 }] } });
    if (!ok.ok) return;
    expect(faixaDaDistancia(0.3, ok.valor.faixas)).toEqual({ faixa: { ateKm: 1.5, taxa: 5 }, deKm: 0 });
    expect(faixaDaDistancia(1.5, ok.valor.faixas)?.faixa.taxa).toBe(5);
    expect(faixaDaDistancia(1.6, ok.valor.faixas)).toEqual({ faixa: { ateKm: 2, taxa: 6 }, deKm: 1.5 });
    expect(faixaDaDistancia(2.51, ok.valor.faixas)).toBeNull();
    r.entrega.faixas = [{ ateKm: '2', taxa: '6,00' }, { ateKm: '3', taxa: '5,00' }];
    expect(converter('entrega', r)).toEqual({ ok: false, erro: 'A faixa até 3 km não pode custar menos que a anterior.' });
    r.entrega.faixas = [{ ateKm: '2', taxa: '6,00' }, { ateKm: '2,0', taxa: '7,00' }];
    expect(converter('entrega', r)).toEqual({ ok: false, erro: 'Há duas faixas até 2 km.' });
    r.entrega.faixas = [{ ateKm: '', taxa: '' }];
    expect(converter('entrega', r)).toEqual({ ok: false, erro: 'Deixe pelo menos uma faixa de distância.' });
  });

  it('confere antes de salvar e explica o erro', () => {
    const r = rascunhoDe(CONFIGURACOES);
    r.entrega.faixas[0]!.ateKm = '0';
    expect(converter('entrega', r)).toEqual({ ok: false, erro: 'Use distâncias em km nas faixas, como 1,5 ou 2.' });
    r.servico.percentual = '12,5';
    expect(converter('servico', r)).toEqual({ ok: true, valor: { percentual: 12.5, canais: ['salao'] } });
    r.caixa.categorias = [' Gelo ', 'Gelo', ''];
    expect(converter('caixa', r)).toEqual({ ok: true, valor: { limiteDespesa: 150, categorias: ['Gelo'] } });
    r.salao.mesas = '0';
    expect(converter('salao', r)).toMatchObject({ ok: false });
    r.horarios.turnos[0]!.inicio = '25:00';
    expect(converter('horarios', r)).toMatchObject({ ok: false, erro: expect.stringMatching(/almoço/) });
  });

  it('formas de pagamento e atraso da cozinha (PAG-002)', () => {
    const r = rascunhoDe(CONFIGURACOES);
    r.pagamento.bandeirasVale = [' Alelo ', 'Alelo', 'Ben'];
    expect(converter('pagamento', r)).toEqual({ ok: true, valor: { bandeirasVale: ['Alelo', 'Ben'] } });
    r.pagamento.bandeirasVale = ['Vale:X'];
    expect(converter('pagamento', r)).toMatchObject({ ok: false });
    r.salao.atrasoCozinha = '0';
    expect(converter('salao', r)).toMatchObject({ ok: false, erro: expect.stringMatching(/cozinha/) });
    r.salao.atrasoCozinha = '15';
    expect(converter('salao', r)).toMatchObject({ ok: true, valor: { atrasoCozinha: 15 } });
  });
});

describe('Este aparelho (INT-005)', () => {
  it('qualquer pessoa que abre a seção pode mudar', () => {
    const s = secaoPorId('aparelho');
    expect(podeAlterar(s, { proprietario: false, diaADia: false })).toBe(true);
  });
});
