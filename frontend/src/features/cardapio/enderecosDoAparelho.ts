import type { CamposEndereco } from '@/domain/endereco';

/**
 * CLI-005: os endereços com nome do cliente ficam só neste celular. O cardápio não mostra endereço
 * nenhum pelo telefone (FIN-034); quem pede escolhe, edita ou apaga os seus aqui.
 */
export interface EnderecoDoAparelho {
  id: string;
  rotulo: string;
  campos: CamposEndereco;
}

const KEY = 'dc.cardapio.enderecos';

export function lerEnderecos(): EnderecoDoAparelho[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as EnderecoDoAparelho[]).filter((e) => e && typeof e.id === 'string' && typeof e.rotulo === 'string' && e.campos) : [];
  } catch {
    return [];
  }
}

export function guardarEnderecos(lista: EnderecoDoAparelho[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(lista.slice(0, 10)));
  } catch {
    /* armazenamento indisponível: vale só nesta visita */
  }
}
