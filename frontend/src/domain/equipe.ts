/**
 * Equipe e permissões individuais (C-06, D-05, D-06, EST-06). A regra vale no backend
 * (`backend/src/acesso/permissoes.ts`); aqui ficam os rótulos e o padrão de cada
 * perfil para a tela mostrar o que vai acontecer antes de salvar.
 */
import type { ProfileId } from './access';

export type PermissaoId =
  | 'ped_criar'
  | 'ped_cancel'
  | 'ped_desc'
  | 'cx_proprio'
  | 'cx_despesa'
  | 'cx_outros'
  | 'en_dev'
  | 'en_acerto'
  | 'cl_restr'
  | 'pr_disp'
  | 'pr_preco'
  | 'fin_ver'
  | 'coz_preparo'
  | 'acesso_externo'
  | 'cfg_dia_a_dia';

export type TelaInicial = 'mesas' | 'pedidos';

export type FuncaoTurno = 'atendente' | 'entregador' | 'ambos' | 'folga';
export type Escala = Record<'almoco' | 'noite', FuncaoTurno>;

export interface PessoaEquipe {
  escala?: Escala | null;
  id: string;
  nome: string;
  apelido: string | null;
  /** O que aparece na tela ("Gerente"); o perfil é que decide o acesso. */
  cargo: string;
  perfil: ProfileId;
  telaInicial: TelaInicial | null;
  celular: string | null;
  ativo: boolean;
  acessoTotal: boolean;
  permissoes: PermissaoId[];
}

export interface NovaPessoaEquipe {
  nome: string;
  apelido?: string;
  cargo: string;
  perfil: ProfileId;
  telaInicial?: TelaInicial;
  celular?: string;
}

export interface AlteracaoPessoaEquipe {
  escala?: Escala | null;
  cargo?: string;
  perfil?: ProfileId;
  telaInicial?: TelaInicial | null;
  permissoes?: PermissaoId[];
}

export const GRUPOS_PERMISSOES: Array<{ nome: string; perms: Array<{ id: PermissaoId; label: string; help?: string }> }> = [
  {
    nome: 'Pedidos',
    perms: [
      { id: 'ped_criar', label: 'Criar e editar pedidos' },
      { id: 'ped_cancel', label: 'Cancelar ou recusar pedidos', help: 'Fica registrado quem cancelou' },
      { id: 'ped_desc', label: 'Dar desconto em pedido' },
    ],
  },
  {
    nome: 'Caixa',
    perms: [
      { id: 'cx_proprio', label: 'Abrir, movimentar e fechar o próprio turno', help: 'Sempre ligado para operadores de caixa' },
      // FIN-010: o limite só avisa, não bloqueia.
      { id: 'cx_despesa', label: 'Pagar despesas pelo caixa', help: 'Acima do limite configurado, o sistema só avisa' },
      { id: 'cx_outros', label: 'Ver fechamentos de outros turnos' },
    ],
  },
  {
    nome: 'Entregas e clientes',
    perms: [
      { id: 'en_dev', label: 'Receber dinheiro dos entregadores' },
      { id: 'en_acerto', label: 'Fazer acerto com entregadores' },
      { id: 'cl_restr', label: 'Ver restrições completas de clientes' },
    ],
  },
  {
    nome: 'Cardápio e gestão',
    perms: [
      { id: 'pr_disp', label: 'Ligar e desligar produtos no cardápio' },
      { id: 'pr_preco', label: 'Alterar preços' },
      { id: 'fin_ver', label: 'Ver financeiro e relatórios' },
    ],
  },
  {
    nome: 'Cozinha',
    perms: [{ id: 'coz_preparo', label: 'Ver pedidos na cozinha e atualizar o preparo', help: 'Para quem trabalha na cozinha (perfil de atendente)' }],
  },
  {
    nome: 'Acesso e configurações',
    // EST-10: vale quando a regra da rede está ligada nas Configurações.
    perms: [
      { id: 'acesso_externo', label: 'Entrar fora do restaurante', help: 'Sem esta permissão, só entra pelo Wi-Fi do restaurante' },
      // D-06, CFG-001: o resto das Configurações continua só com os proprietários.
      { id: 'cfg_dia_a_dia', label: 'Alterar configurações do dia a dia', help: 'Horários, cardápio digital, mesas e motivos de recusa' },
    ],
  },
];

export const TODAS_PERMISSOES: PermissaoId[] = GRUPOS_PERMISSOES.flatMap((g) => g.perms.map((p) => p.id));

/** Mesmo padrão do backend (`PADRAO_DO_PERFIL`): é o ponto de partida ao cadastrar ou trocar o perfil. */
export const PADRAO_DO_PERFIL: Record<Exclude<ProfileId, 'proprietario'>, PermissaoId[]> = {
  gerente: ['ped_criar', 'ped_cancel', 'ped_desc', 'cx_proprio', 'cx_despesa', 'cx_outros', 'en_dev', 'en_acerto', 'cl_restr', 'pr_disp', 'pr_preco', 'acesso_externo'],
  caixa: ['ped_criar', 'ped_cancel', 'cx_proprio', 'cx_despesa', 'en_dev', 'en_acerto', 'pr_disp'],
  atendente: ['ped_criar', 'pr_disp'],
  entregador: ['acesso_externo'],
};

/** Permissões que o perfil sempre tem. */
export const FIXAS_DO_PERFIL: Partial<Record<ProfileId, PermissaoId[]>> = { caixa: ['cx_proprio'] };

export const PERFIS_EQUIPE: Array<{ value: ProfileId; label: string }> = [
  { value: 'proprietario', label: 'Acesso total (proprietário)' },
  { value: 'gerente', label: 'Gerente' },
  { value: 'caixa', label: 'Operador de caixa' },
  { value: 'atendente', label: 'Atendente, garçom ou cozinha' },
  { value: 'entregador', label: 'Entregador' },
];

export function permissoesIniciais(perfil: ProfileId): PermissaoId[] {
  return perfil === 'proprietario' ? [...TODAS_PERMISSOES] : normalizar(perfil, PADRAO_DO_PERFIL[perfil]);
}

/** Junta as escolhidas com as fixas, na ordem da tela. */
export function normalizar(perfil: ProfileId, escolhidas: Iterable<PermissaoId>): PermissaoId[] {
  const set = new Set([...escolhidas, ...(FIXAS_DO_PERFIL[perfil] ?? [])]);
  return TODAS_PERMISSOES.filter((p) => set.has(p));
}

/** Quantas permissões mudaram em relação ao que está salvo. */
export function alteracoes(atual: PermissaoId[], salvo: PermissaoId[]): number {
  const a = new Set(atual);
  const s = new Set(salvo);
  return TODAS_PERMISSOES.filter((p) => a.has(p) !== s.has(p)).length;
}

export function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  const primeira = partes[0] ?? '';
  const ultima = partes.length > 1 ? (partes.at(-1) ?? '') : primeira.slice(1);
  return ((primeira[0] ?? '') + (ultima[0] ?? '')).toUpperCase();
}
