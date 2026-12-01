/**
 * Perfis, módulos e matriz de acesso — tela "Arquitetura de navegação".
 * 2 = completo, 1 = parcial (ajustável pelos proprietários), 0 = sem acesso.
 * ATENÇÃO: no frontend isto só decide o que aparece no menu. A autorização
 * real precisa ser feita pelo backend.
 */
import type { IconName } from '@/components/ui';

export type ProfileId = 'proprietario' | 'gerente' | 'caixa' | 'atendente' | 'entregador';

export const PROFILES: Array<{ id: ProfileId; label: string }> = [
  { id: 'proprietario', label: 'Proprietário' },
  { id: 'gerente', label: 'Gerente' },
  { id: 'caixa', label: 'Operador de caixa' },
  { id: 'atendente', label: 'Atendente e garçom' },
  { id: 'entregador', label: 'Entregador' },
];

export type ModuleId =
  | 'painel'
  | 'pedidos'
  | 'entregas'
  | 'clientes'
  | 'caixa'
  | 'financeiro'
  | 'relatorios'
  | 'compras'
  | 'estoque'
  | 'produtos'
  | 'promocoes'
  | 'funcionarios'
  | 'permissoes'
  | 'configuracoes';

export type AccessLevel = 0 | 1 | 2;

export interface ModuleDef {
  id: ModuleId;
  label: string;
  icon: IconName;
  path: string;
  /** Acesso por perfil, na ordem de PROFILES. */
  access: [AccessLevel, AccessLevel, AccessLevel, AccessLevel, AccessLevel];
}

export const MODULES: Record<ModuleId, ModuleDef> = {
  painel: { id: 'painel', label: 'Início', icon: 'home', path: '/inicio', access: [2, 2, 1, 1, 1] },
  pedidos: { id: 'pedidos', label: 'Pedidos', icon: 'pedidos', path: '/pedidos', access: [2, 2, 2, 2, 1] },
  entregas: { id: 'entregas', label: 'Entregas', icon: 'entregas', path: '/entregas', access: [2, 2, 1, 0, 1] },
  clientes: { id: 'clientes', label: 'Clientes', icon: 'clientes', path: '/clientes', access: [2, 2, 1, 1, 0] },
  caixa: { id: 'caixa', label: 'Caixa do turno', icon: 'caixa', path: '/caixa', access: [2, 2, 1, 0, 0] },
  financeiro: { id: 'financeiro', label: 'Financeiro', icon: 'financeiro', path: '/financeiro', access: [2, 1, 0, 0, 0] },
  relatorios: { id: 'relatorios', label: 'Relatórios', icon: 'relatorios', path: '/relatorios', access: [2, 1, 0, 0, 0] },
  compras: { id: 'compras', label: 'Compras e fornecedores', icon: 'compras', path: '/compras', access: [2, 1, 0, 0, 0] },
  estoque: { id: 'estoque', label: 'Estoque', icon: 'estoque', path: '/estoque', access: [2, 2, 0, 0, 0] },
  produtos: { id: 'produtos', label: 'Produtos e cardápio', icon: 'produtos', path: '/produtos', access: [2, 2, 1, 1, 0] },
  promocoes: { id: 'promocoes', label: 'Promoções', icon: 'promocoes', path: '/promocoes', access: [2, 1, 0, 0, 0] },
  funcionarios: { id: 'funcionarios', label: 'Funcionários', icon: 'funcionarios', path: '/funcionarios', access: [2, 1, 0, 0, 0] },
  permissoes: { id: 'permissoes', label: 'Usuários e permissões', icon: 'permissoes', path: '/permissoes', access: [2, 0, 0, 0, 0] },
  // Configurações não aparece na matriz do design; assumido só para proprietários (ver PENDENCIAS).
  configuracoes: { id: 'configuracoes', label: 'Configurações', icon: 'config', path: '/configuracoes', access: [2, 0, 0, 0, 0] },
};

export function accessOf(module: ModuleId, profile: ProfileId): AccessLevel {
  const i = PROFILES.findIndex((p) => p.id === profile);
  return MODULES[module].access[i] ?? 0;
}

export function canSee(module: ModuleId, profile: ProfileId): boolean {
  return accessOf(module, profile) > 0;
}

/** Grupos do menu lateral, nomeados pela tarefa. */
export const NAV_GROUPS: Array<{ label: string; items: ModuleId[] }> = [
  { label: '', items: ['painel'] },
  { label: 'Atendimento', items: ['pedidos', 'entregas', 'clientes'] },
  { label: 'Dinheiro', items: ['caixa', 'financeiro', 'relatorios'] },
  { label: 'Compras e estoque', items: ['compras', 'estoque'] },
  { label: 'Cardápio digital', items: ['produtos', 'promocoes'] },
  { label: 'Equipe', items: ['funcionarios', 'permissoes'] },
];

export interface TabDef {
  label: string;
  icon: IconName;
  path: string;
}

/** Barra inferior no celular, por perfil (até 5 itens; "Mais" abre o menu completo). */
export const BOTTOM_TABS: Record<ProfileId, TabDef[]> = {
  proprietario: [
    { label: 'Início', icon: 'home', path: '/inicio' },
    { label: 'Pedidos', icon: 'pedidos', path: '/pedidos' },
    { label: 'Caixa', icon: 'caixa', path: '/caixa' },
    { label: 'Financeiro', icon: 'financeiro', path: '/financeiro' },
  ],
  gerente: [
    { label: 'Início', icon: 'home', path: '/inicio' },
    { label: 'Pedidos', icon: 'pedidos', path: '/pedidos' },
    { label: 'Caixa', icon: 'caixa', path: '/caixa' },
    { label: 'Entregas', icon: 'entregas', path: '/entregas' },
  ],
  caixa: [
    { label: 'Caixa', icon: 'caixa', path: '/caixa' },
    { label: 'Pedidos', icon: 'pedidos', path: '/pedidos' },
    { label: 'Novo', icon: 'novo', path: '/pedidos/novo' },
    { label: 'Entregas', icon: 'entregas', path: '/entregas' },
  ],
  // A tela "Garçom" usa Mesas, Pedidos, Novo e Mais; a Arquitetura listava também
  // "Cardápio". Seguimos a tela (ver AUDITORIA, D-03); Cardápio fica em "Mais".
  atendente: [
    { label: 'Mesas', icon: 'mesas', path: '/mesas' },
    { label: 'Pedidos', icon: 'pedidos', path: '/pedidos' },
    { label: 'Novo', icon: 'novo', path: '/pedidos/novo' },
  ],
  // A tela do entregador tem 2 abas; a Arquitetura previa também "Perfil"
  // (ver AUDITORIA, D-04). O perfil abre pelo avatar no topo.
  entregador: [
    { label: 'Minhas entregas', icon: 'entregas', path: '/entregador' },
    { label: 'Meu acerto', icon: 'venda', path: '/entregador/acerto' },
  ],
};

/** Tela inicial de cada perfil após entrar. */
export const HOME_BY_PROFILE: Record<ProfileId, { path: string; label: string }> = {
  proprietario: { path: '/inicio', label: 'Início, com o painel' },
  gerente: { path: '/inicio', label: 'Início, com o painel' },
  caixa: { path: '/caixa', label: 'Caixa do turno' },
  atendente: { path: '/mesas', label: 'Pedidos' },
  entregador: { path: '/entregador', label: 'Minhas entregas' },
};
