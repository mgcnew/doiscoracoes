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
}
