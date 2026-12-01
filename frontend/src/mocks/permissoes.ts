export type PermProfile = 'ger' | 'op' | 'at' | 'en';

export const PERM_USERS: Array<{ ini: string; nome: string; acesso: string; perfil: string; owner?: boolean }> = [
  { ini: 'VA', nome: 'Valdeci', acesso: 'Celular e computador', perfil: 'Proprietário', owner: true },
  { ini: 'VN', nome: 'Vanessa', acesso: 'Celular e computador', perfil: 'Proprietária', owner: true },
  { ini: 'RL', nome: 'Rafael Lima', acesso: 'Último acesso hoje, 17h46', perfil: 'Operador de caixa' },
  { ini: 'JM', nome: 'Juliana Martins', acesso: 'Último acesso hoje, 15h22', perfil: 'Operador de caixa' },
  { ini: 'CF', nome: 'Camila Ferreira', acesso: 'Último acesso hoje, 18h02', perfil: 'Atendente' },
  { ini: 'PH', nome: 'Paulo Henrique', acesso: 'Último acesso hoje, 18h10', perfil: 'Garçom' },
  { ini: 'MV', nome: 'Marcos Vieira', acesso: 'Só pelo celular', perfil: 'Entregador' },
  { ini: 'DI', nome: 'Diego Santos', acesso: 'Só pelo celular', perfil: 'Entregador' },
  { ini: 'AS', nome: 'Aparecida Souza', acesso: 'Tela da cozinha', perfil: 'Cozinha' },
];

export const PERM_GROUPS: Array<{ nome: string; perms: Array<{ id: string; label: string; help?: string; lockedFor?: PermProfile }> }> = [
  { nome: 'Pedidos', perms: [{ id: 'ped_criar', label: 'Criar e editar pedidos' }, { id: 'ped_cancel', label: 'Cancelar ou recusar pedidos', help: 'Fica registrado quem cancelou' }, { id: 'ped_desc', label: 'Dar desconto em pedido' }] },
  { nome: 'Caixa', perms: [{ id: 'cx_proprio', label: 'Abrir, movimentar e fechar o próprio turno', help: 'Sempre ligado para operadores de caixa', lockedFor: 'op' }, { id: 'cx_despesa', label: 'Pagar pequenas despesas', help: 'Até R$ 150,00 por saída' }, { id: 'cx_outros', label: 'Ver fechamentos de outros turnos' }] },
  { nome: 'Entregas e clientes', perms: [{ id: 'en_dev', label: 'Receber dinheiro dos motoboys' }, { id: 'en_acerto', label: 'Fazer acerto com motoboys' }, { id: 'cl_restr', label: 'Ver restrições completas de clientes' }] },
  { nome: 'Cardápio e gestão', perms: [{ id: 'pr_disp', label: 'Ligar e desligar produtos no cardápio' }, { id: 'pr_preco', label: 'Alterar preços' }, { id: 'fin_ver', label: 'Ver financeiro e relatórios' }] },
];

const b = (s: string) => Object.fromEntries(s.split(' ').map((kv) => { const [k, v] = kv.split('='); return [k ?? '', v === '1']; })) as Record<string, boolean>;

export const PERM_DEFAULTS: Record<PermProfile, Record<string, boolean>> = {
  ger: b('ped_criar=1 ped_cancel=1 ped_desc=1 cx_proprio=1 cx_despesa=1 cx_outros=1 en_dev=1 en_acerto=1 cl_restr=1 pr_disp=1 pr_preco=1 fin_ver=0'),
  op: b('ped_criar=1 ped_cancel=1 ped_desc=0 cx_proprio=1 cx_despesa=1 cx_outros=0 en_dev=1 en_acerto=1 cl_restr=0 pr_disp=1 pr_preco=0 fin_ver=0'),
  at: b('ped_criar=1 ped_cancel=0 ped_desc=0 cx_proprio=0 cx_despesa=0 cx_outros=0 en_dev=0 en_acerto=0 cl_restr=0 pr_disp=1 pr_preco=0 fin_ver=0'),
  en: b('ped_criar=0 ped_cancel=0 ped_desc=0 cx_proprio=0 cx_despesa=0 cx_outros=0 en_dev=0 en_acerto=0 cl_restr=0 pr_disp=0 pr_preco=0 fin_ver=0'),
};

export const PERM_PROFILES: Array<{ id: PermProfile; label: string }> = [
  { id: 'ger', label: 'Gerente' },
  { id: 'op', label: 'Operador de caixa' },
  { id: 'at', label: 'Atendente e garçom' },
  { id: 'en', label: 'Entregador' },
];
