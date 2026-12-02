import type { EquipeService } from '../contracts/equipe';
import type { PessoaEquipe } from '@/domain/equipe';
import { api } from './client';

/** Rotas `/pessoas` do backend; os erros da API já chegam com a mensagem para a tela. */
export const httpEquipe: EquipeService = {
  async listar() {
    return (await api<{ pessoas: PessoaEquipe[] }>('GET', '/pessoas')).pessoas;
  },
  cadastrar: (dados) => api('POST', '/pessoas', dados),
  alterar: (id, mudancas) => api('PATCH', `/pessoas/${id}`, mudancas),
  desativar: (id, motivo) => api('POST', `/pessoas/${id}/desativar`, { motivo }),
  reativar: (id) => api('POST', `/pessoas/${id}/reativar`, {}),
  async redefinirPin(id, motivo) {
    return (await api<{ pinProvisorio: string }>('POST', `/pessoas/${id}/redefinir-pin`, { motivo })).pinProvisorio;
  },
};
