/**
 * FID-001: fidelidade colecionável do cliente (sem prêmio por enquanto). O servidor calcula tudo
 * dos pedidos concluídos; a tela só mostra.
 */
export const ADESIVOS = [
  { id: 'forno', nome: 'Forno a lenha' },
  { id: 'pizzaiolo', nome: 'Pizzaiolo' },
  { id: 'fatia-coracao', nome: 'Fatia do coração' },
  { id: 'dois-coracoes', nome: 'Dois corações' },
  { id: 'rolo-de-massa', nome: 'Rolo de massa' },
  { id: 'manjericao', nome: 'Manjericão' },
  { id: 'tomate', nome: 'Tomate feliz' },
  { id: 'queijo', nome: 'Queijo puxa-puxa' },
  { id: 'entregador', nome: 'Entregador' },
  { id: 'caixas', nome: 'Caixas de presente' },
  { id: 'chapeu', nome: 'Chapéu de chef' },
  { id: 'pimenta', nome: 'Pimenta estilosa' },
] as const;

export const TROFEUS = {
  'primeira-fatia': { nome: 'Primeira fatia', texto: 'Primeiro pedido concluído.' },
  explorador: { nome: 'Explorador', texto: 'Provou 5 sabores de pizza diferentes.' },
  'meio-a-meio': { nome: 'Meio a meio mestre', texto: 'Pediu 5 pizzas meio a meio.' },
  fiel: { nome: 'Fiel da casa', texto: 'Pediu em 4 semanas seguidas.' },
} as const;

export type IdTrofeu = keyof typeof TROFEUS;

export interface Fidelidade {
  /** Primeiro nome do cliente; null quando nenhum pedido deste celular está ligado a um cadastro. */
  nome: string | null;
  /** Selos dos últimos 12 meses. */
  selos: number;
  adesivos: Array<{ id: string; pedido: number; em: string }>;
  trofeus: Array<{ id: IdTrofeu; progresso: number; meta: number; conquistado: boolean }>;
}

export const SEM_FIDELIDADE: Fidelidade = { nome: null, selos: 0, adesivos: [], trofeus: [] };
export const imagemDoAdesivo = (id: string) => `/colecao/${id}.webp`;
export const imagemDoTrofeu = (id: string) => `/colecao/trofeu-${id === 'meio-a-meio' ? 'meio-a-meio' : id}.webp`;
