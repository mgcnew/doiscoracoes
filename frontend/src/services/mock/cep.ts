import type { CepService, EnderecoDoCep } from '../contracts/cep';

/** Demonstração: alguns CEPs de exemplo, sem internet. */
const CEPS: Record<string, Omit<EnderecoDoCep, 'cep'>> = {
  '37500000': { rua: '', bairro: '', cidade: 'Cidade Exemplo', uf: 'MG', atendida: true },
  '37500018': { rua: 'Rua Coronel Pedro', bairro: 'Centro', cidade: 'Cidade Exemplo', uf: 'MG', atendida: true },
  '37500042': { rua: 'Avenida Brasil', bairro: 'Jardim América', cidade: 'Cidade Exemplo', uf: 'MG', atendida: true },
  '37505000': { rua: '', bairro: '', cidade: 'Cidade Vizinha', uf: 'MG', atendida: false },
};

export const mockCep: CepService = {
  async buscar(cep) {
    const d = cep.replace(/\D/g, '');
    const achado = CEPS[d];
    return achado ? { cep: d, ...achado } : null;
  },
  async cidades() {
    return ['Cidade Exemplo'];
  },
};
