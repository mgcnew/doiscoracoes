import { describe, expect, it } from 'vitest';
import { alteracoes, iniciaisDe, normalizar, permissoesIniciais } from './equipe';

describe('equipe', () => {
  it('conta só as permissões diferentes do que está salvo', () => {
    expect(alteracoes(['ped_criar', 'pr_disp'], ['ped_criar', 'ped_desc'])).toBe(2);
    expect(alteracoes(['ped_criar'], ['ped_criar'])).toBe(0);
  });

  it('o operador de caixa nunca perde o próprio turno', () => {
    expect(normalizar('caixa', [])).toEqual(['cx_proprio']);
    expect(normalizar('atendente', [])).toEqual([]);
  });

  it('padrão por perfil, e acesso total com tudo', () => {
    expect(permissoesIniciais('atendente')).toEqual(['ped_criar', 'pr_disp']);
    // EST-10: o entregador trabalha na rua.
    expect(permissoesIniciais('entregador')).toEqual(['acesso_externo']);
    expect(permissoesIniciais('proprietario')).toContain('fin_ver');
  });

  it('iniciais', () => {
    expect(iniciaisDe('Paulo Henrique')).toBe('PH');
    expect(iniciaisDe('Valdeci')).toBe('VA');
  });
});
