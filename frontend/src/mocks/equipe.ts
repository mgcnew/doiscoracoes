import type { PessoaEquipe } from '@/domain/equipe';
import { normalizar, permissoesIniciais } from '@/domain/equipe';
import type { ProfileId } from '@/domain/access';

const p = (id: string, nome: string, cargo: string, perfil: ProfileId, extra: Partial<PessoaEquipe> = {}): PessoaEquipe => ({
  id,
  nome,
  apelido: null,
  cargo,
  perfil,
  telaInicial: perfil === 'atendente' ? 'mesas' : null,
  celular: null,
  ativo: true,
  acessoTotal: perfil === 'proprietario',
  permissoes: permissoesIniciais(perfil),
  ...extra,
});

/** Equipe fictícia da tela "Usuários e permissões", já no formato do backend. */
export const EQUIPE: PessoaEquipe[] = [
  p('valdeci', 'Valdeci', 'Proprietário', 'proprietario'),
  p('vanessa', 'Vanessa', 'Gerente', 'proprietario'),
  p('rafael', 'Rafael Lima', 'Operador de caixa', 'caixa'),
  p('juliana', 'Juliana Martins', 'Operadora de caixa', 'caixa'),
  p('camila', 'Camila Ferreira', 'Atendente', 'atendente', { telaInicial: 'pedidos' }),
  p('paulo', 'Paulo Henrique', 'Garçom', 'atendente'),
  p('marcos', 'Marcos Vieira', 'Entregador', 'entregador'),
  p('diego', 'Diego Santos', 'Entregador', 'entregador'),
  // D-05: cozinha é atendente com a permissão de preparo.
  p('aparecida', 'Aparecida Souza', 'Cozinha', 'atendente', { permissoes: normalizar('atendente', ['coz_preparo']) }),
];
