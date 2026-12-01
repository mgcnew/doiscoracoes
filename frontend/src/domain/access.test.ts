import { describe, expect, it } from 'vitest';
import { accessOf, canSee } from './access';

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
