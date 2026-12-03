/** Configurações gerais do restaurante. */

export const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'] as const;
export type Dia = (typeof DIAS)[number];

export interface Impressora {
  nome: string;
  uso: string;
  ok: boolean;
  situacao: string;
}

export interface Configuracoes {
  restaurante: { nome: string; cnpj: string; telefone: string; endereco: string };
  /** Turnos de venda: almoço (restaurante) e noite (pizzaria). */
  turnos: Array<{ titulo: string; horario: string; destaque: string; id?: 'almoco' | 'noite'; inicio?: string; fim?: string }>;
  /** Aberto ou fechado em cada turno de cada dia. */
  horarios: Record<Dia, { almoco: boolean; noite: boolean }>;
  /** EST-02: valor-base até `kmBase`, mais `porKm` por km excedente (arredondado para cima). Reais. */
  entrega: { base: number; kmBase: number; porKm: number; maxKm: number; origem: string };
  /** Situação das integrações (as chaves ficam no servidor). */
  integracoes: { rota: boolean; whatsapp: boolean };
  caixa: { fundoFixo: number; limiteDespesa: number; categorias: string[] };
  /** Situação ilustrativa: a integração com impressoras ainda não existe. */
  impressoras: Impressora[];
  cardapio: { confirmarPedidos: boolean };
}
