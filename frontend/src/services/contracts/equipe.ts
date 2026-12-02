import type { AlteracaoPessoaEquipe, NovaPessoaEquipe, PessoaEquipe } from '@/domain/equipe';

/**
 * Equipe e permissões por pessoa (tela "Usuários e permissões"). Só quem tem acesso
 * total usa; com a API, o backend confere isso e grava a auditoria. Erros chegam
 * como Error com a mensagem para mostrar à pessoa.
 */
export interface EquipeService {
  listar(): Promise<PessoaEquipe[]>;
  /** Devolve o PIN inicial, que só aparece aqui (D-11). */
  cadastrar(dados: NovaPessoaEquipe): Promise<{ pessoa: PessoaEquipe; pinInicial: string }>;
  alterar(id: string, mudancas: AlteracaoPessoaEquipe): Promise<PessoaEquipe>;
  desativar(id: string, motivo: string): Promise<PessoaEquipe>;
  reativar(id: string): Promise<PessoaEquipe>;
  /** Novo PIN provisório; derruba as sessões e desbloqueia. */
  redefinirPin(id: string, motivo: string): Promise<string>;
}
