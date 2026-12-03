import { describe, expect, it } from 'vitest';
import { BANCOS, seloDaConta, siglaDoNome } from './bancos';

describe('selo da conta', () => {
  it('usa sigla e cor do banco escolhido', () => {
    expect(seloDaConta({ nome: 'Conta principal', banco: 'nubank', tipo: 'banco' })).toMatchObject({ tipo: 'banco', banco: { sigla: 'NU' } });
  });

  it('sem banco: ícone pelo tipo ou iniciais do nome', () => {
    expect(seloDaConta({ nome: 'Maquininha', tipo: 'maquininha' })).toEqual({ tipo: 'icone', icone: 'cartao' });
    expect(seloDaConta({ nome: 'Cofre', tipo: 'outra' })).toEqual({ tipo: 'icone', icone: 'dinheiro' });
    expect(seloDaConta({ nome: 'Conta principal', banco: 'outro', tipo: 'banco' })).toEqual({ tipo: 'iniciais', sigla: 'CP' });
  });

  it('iniciais pulam palavras curtas', () => {
    expect(siglaDoNome('Banco do Nordeste')).toBe('BN');
    expect(siglaDoNome('Pix')).toBe('PI');
    expect(siglaDoNome('Conta 2')).toBe('C2');
  });

  it('cada banco tem id único e sigla de duas letras', () => {
    expect(new Set(BANCOS.map((b) => b.id)).size).toBe(BANCOS.length);
    expect(BANCOS.every((b) => b.sigla.length === 2)).toBe(true);
  });
});
