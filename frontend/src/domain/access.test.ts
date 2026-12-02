import { describe, expect, it } from 'vitest';
import { accessOf, canSee } from './access';
import { moduloDoCaminho, podeVer, tem } from './user';

describe('matriz de acesso (Arquitetura)', () => {
  it('proprietário vê tudo', () => {
    expect(canSee('permissoes', 'proprietario')).toBe(true);
    expect(accessOf('financeiro', 'proprietario')).toBe(2);
  });
  it('gerente tem financeiro parcial e não vê permissões', () => {
    expect(accessOf('financeiro', 'gerente')).toBe(1);
    expect(canSee('permissoes', 'gerente')).toBe(false);
  });
  it('entregador não vê caixa nem clientes', () => {
    expect(canSee('caixa', 'entregador')).toBe(false);
    expect(canSee('clientes', 'entregador')).toBe(false);
    expect(accessOf('entregas', 'entregador')).toBe(1);
  });
});

describe('menu pelas permissões da pessoa (C-09, D-05)', () => {
  const gerente = { profile: 'gerente' as const };
  it('gerente só vê Financeiro e Relatórios com a permissão específica', () => {
    expect(podeVer(gerente, 'financeiro')).toBe(false);
    expect(podeVer({ ...gerente, permissoes: ['fin_ver'] }, 'financeiro')).toBe(true);
    expect(podeVer({ ...gerente, permissoes: ['fin_ver'] }, 'relatorios')).toBe(true);
  });
  it('caixa sem o próprio turno nem outros fechamentos não vê o Caixa', () => {
    expect(podeVer({ profile: 'gerente', permissoes: [] }, 'caixa')).toBe(false);
    expect(podeVer({ profile: 'caixa' }, 'caixa')).toBe(true);
  });
  it('proprietário vê tudo, sem depender da lista', () => {
    expect(podeVer({ profile: 'proprietario', permissoes: [] }, 'financeiro')).toBe(true);
    expect(tem({ profile: 'proprietario' }, 'coz_preparo')).toBe(true);
  });
  it('cozinha: atendente só com a permissão de preparo', () => {
    expect(tem({ profile: 'atendente' }, 'coz_preparo')).toBe(false);
    expect(tem({ profile: 'atendente', permissoes: ['coz_preparo'] }, 'coz_preparo')).toBe(true);
  });
  it('módulo de um caminho do menu', () => {
    expect(moduloDoCaminho('/pedidos/novo')).toBe('pedidos');
    expect(moduloDoCaminho('/financeiro')).toBe('financeiro');
    expect(moduloDoCaminho('/mesas')).toBeUndefined();
  });
});
