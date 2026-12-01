import type { StaffUser } from '@/domain/user';

/** Equipe fictícia usada no protótipo (tela "Acesso ao sistema"). */
export const STAFF: StaffUser[] = [
  { id: 'valdeci', initials: 'VA', name: 'Valdeci', roleLabel: 'Proprietário', profile: 'proprietario', avatar: 'wine', homeLabel: 'Início, com o painel' },
  { id: 'vanessa', initials: 'VN', name: 'Vanessa', roleLabel: 'Proprietária', profile: 'proprietario', avatar: 'gold', homeLabel: 'Início, com o painel' },
  { id: 'rafael', initials: 'RL', name: 'Rafael', roleLabel: 'Operador de caixa', profile: 'caixa', avatar: 'green', homeLabel: 'Caixa do turno' },
  { id: 'juliana', initials: 'JM', name: 'Juliana', roleLabel: 'Operadora de caixa', profile: 'caixa', avatar: 'green', homeLabel: 'Caixa do turno' },
  { id: 'camila', initials: 'CF', name: 'Camila', roleLabel: 'Atendente', profile: 'atendente', avatar: 'blue', homeLabel: 'Pedidos' },
  { id: 'paulo', initials: 'PH', name: 'Paulo', roleLabel: 'Garçom', profile: 'atendente', avatar: 'blue', homeLabel: 'Mesas' },
  { id: 'marcos', initials: 'MV', name: 'Marcos', roleLabel: 'Entregador', profile: 'entregador', avatar: 'neutral', homeLabel: 'Minhas entregas' },
  { id: 'diego', initials: 'DS', name: 'Diego', roleLabel: 'Entregador', profile: 'entregador', avatar: 'neutral', homeLabel: 'Minhas entregas' },
];
