/**
 * Perfis-base e permissões individuais (C-06, C-09, D-05, D-06, EST-06).
 * O perfil-base só dá o ponto de partida: as permissões são de cada pessoa.
 */

export const PERFIS = ['proprietario', 'gerente', 'caixa', 'atendente', 'entregador'] as const;
export type Perfil = (typeof PERFIS)[number];

/** Tela inicial configurável de atendentes e garçons (C-06). */
export const TELAS_INICIAIS = ['mesas', 'pedidos'] as const;
export type TelaInicial = (typeof TELAS_INICIAIS)[number];

/** Permissões que se concedem a uma pessoa. Os ids são os da tela "Usuários e permissões". */
export const PERMISSOES = [
  'ped_criar', // Criar e editar pedidos
  'ped_cancel', // Cancelar ou recusar pedidos
  'ped_desc', // Dar desconto em pedido
  'cx_proprio', // Abrir, movimentar e fechar o próprio turno
  'cx_despesa', // Pagar despesas pelo caixa (o limite da FIN-010 só avisa)
  'cx_outros', // Ver fechamentos de outros turnos
  'en_dev', // Receber dinheiro dos entregadores
  'en_acerto', // Fazer acerto com entregadores
  'cl_restr', // Ver restrições completas de clientes
  'pr_disp', // Ligar e desligar produtos no cardápio
  'pr_preco', // Alterar preços
  'fin_ver', // Ver financeiro e relatórios (C-09)
  'coz_preparo', // Ver pedidos na cozinha e atualizar o preparo (D-05)
  'acesso_externo', // Entrar fora do restaurante (EST-10)
  'cfg_dia_a_dia', // Alterar configurações do dia a dia: horários, cardápio digital, salão (D-06, CFG-001)
] as const;
export type Permissao = (typeof PERMISSOES)[number];

/**
 * Ações que nunca se concedem: só quem tem acesso total faz (D-06, EST-06).
 * Alterar permissões, parâmetros financeiros sensíveis e integrações, e cadastrar a equipe.
 */
export const EXCLUSIVAS_ACESSO_TOTAL = ['gerir_equipe', 'cfg_sensivel', 'integracoes'] as const;
export type AcaoExclusiva = (typeof EXCLUSIVAS_ACESSO_TOTAL)[number];

/** Ponto de partida de cada perfil-base ao cadastrar a pessoa (tela de Permissões do design). */
export const PADRAO_DO_PERFIL: Record<Exclude<Perfil, 'proprietario'>, readonly Permissao[]> = {
  gerente: ['ped_criar', 'ped_cancel', 'ped_desc', 'cx_proprio', 'cx_despesa', 'cx_outros', 'en_dev', 'en_acerto', 'cl_restr', 'pr_disp', 'pr_preco', 'acesso_externo'],
  caixa: ['ped_criar', 'ped_cancel', 'cx_proprio', 'cx_despesa', 'en_dev', 'en_acerto', 'pr_disp'],
  atendente: ['ped_criar', 'pr_disp'],
  // EST-10: o entregador trabalha na rua.
  entregador: ['acesso_externo'],
};

/** Permissões que o perfil sempre tem, sem poder desligar ("Sempre ligado para operadores de caixa"). */
export const FIXAS_DO_PERFIL: Partial<Record<Perfil, readonly Permissao[]>> = {
  caixa: ['cx_proprio'],
};

export const temAcessoTotal = (perfil: Perfil) => perfil === 'proprietario';

/** Quem está fazendo a ação, já carregado do banco. */
export interface Ator {
  entregaSimultanea?: boolean;
  id: string;
  perfil: Perfil;
  permissoes: ReadonlySet<Permissao>;
}

export function pode(ator: Ator, acao: Permissao | AcaoExclusiva): boolean {
  if (temAcessoTotal(ator.perfil)) return true;
  return (PERMISSOES as readonly string[]).includes(acao) && ator.permissoes.has(acao as Permissao);
}

/** Junta as permissões escolhidas com as fixas do perfil, sem repetição e em ordem estável. */
export function normalizarPermissoes(perfil: Perfil, escolhidas: Iterable<Permissao>): Permissao[] {
  if (temAcessoTotal(perfil)) return [];
  const set = new Set<Permissao>([...escolhidas, ...(FIXAS_DO_PERFIL[perfil] ?? [])]);
  return PERMISSOES.filter((p) => set.has(p));
}
