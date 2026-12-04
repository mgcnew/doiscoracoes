/** Clientes: ficha, contatos, preferências e restrição de atendimento. */

export interface Customer {
  id: string;
  nome: string;
  tel: string;
  desde: string;
  resumo: string;
  pedidos: string;
  /** Restrição completa: só proprietários e gerentes. */
  restr?: string;
  /** Orientação curta para quem atende. */
  restrShort?: string;
  contatos: Array<{ icon: 'tel' | 'local'; v: string; label: string }>;
  prefs: string[];
  hist: Array<{ data: string; n: string; itens: string; tipo: string; v: string }>;
  /** Com a API: o que a tela de editar e o fiado precisam (centavos). */
  observacoes?: string;
  enderecos?: Array<{ id?: string; endereco: string; rotulo: string; preferido: boolean }>;
  limiteCredito?: number | null;
  restricaoCredito?: boolean;
  fiadoEmAberto?: number;
  /** CLI-003: bloqueado para pedidos novos, desde quando e por quê. */
  bloqueio?: { desde: string; motivo: string } | null;
}

export interface AlteracaoCliente {
  nome?: string;
  tel?: string;
  observacoes?: string;
  prefs?: string[];
  /** Só quem vê as restrições completas (CLI-001). */
  restr?: string;
  restrShort?: string;
  confirmarTelefone?: boolean;
}
