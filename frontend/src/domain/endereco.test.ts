import { describe, expect, it } from 'vitest';
import { ENDERECO_VAZIO, faltaNoEndereco, lerEndereco, montarEndereco } from './endereco';

describe('endereço em campos (CLI-004, CLI-005)', () => {
  const completo = { cep: '37500-018', rua: 'Rua Coronel Pedro', numero: '120', complemento: 'Apto 2', bairro: 'Centro', cidade: 'Itajubá', uf: 'MG', referencia: 'casa azul' };

  it('monta o texto padronizado e lê de volta para editar', () => {
    const texto = montarEndereco(completo);
    expect(texto).toBe('Rua Coronel Pedro, 120 - Apto 2 - Centro, Itajubá/MG, 37500-018 (Ref.: casa azul)');
    expect(lerEndereco(texto)).toEqual(completo);
    const simples = { ...ENDERECO_VAZIO, rua: 'Rua A', numero: 'S/N', bairro: 'Vila Nova' };
    expect(lerEndereco(montarEndereco(simples))).toEqual(simples);
  });

  it('endereço antigo, digitado livre, vai inteiro para a rua; falta rua, número e bairro', () => {
    expect(lerEndereco('Rua Tiradentes 1120 centro')).toEqual({ ...ENDERECO_VAZIO, rua: 'Rua Tiradentes 1120 centro' });
    expect(faltaNoEndereco(ENDERECO_VAZIO)).toBe('Falta rua, número (ou S/N), bairro no endereço.');
    expect(faltaNoEndereco({ ...completo, cep: '3750' })).toBe('O CEP tem 8 números.');
  });
});
