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
  // FID-002: a coleção passa a 24.
  { id: 'azeitona', nome: 'Azeitona sapeca' },
  { id: 'cogumelo', nome: 'Cogumelo' },
  { id: 'calabresa', nome: 'Calabresa' },
  { id: 'pa-de-forno', nome: 'Pá de forno' },
  { id: 'refrigerante', nome: 'Refri gelado' },
  { id: 'cebola', nome: 'Cebola chorona' },
  { id: 'oregano', nome: 'Orégano' },
  { id: 'cortador', nome: 'Cortador de pizza' },
  { id: 'pizza-inteira', nome: 'Pizza inteira' },
  { id: 'farinha', nome: 'Saco de farinha' },
  { id: 'azeite', nome: 'Azeite' },
  { id: 'campainha', nome: 'Pedido pronto!' },
] as const;

/** FID-002: adesivos de edição limitada, só na semana de cada data (o Carnaval, de sábado a terça). */
export const DATAS = [
  { id: 'carnaval', nome: 'Carnaval' },
  { id: 'pascoa', nome: 'Páscoa' },
  { id: 'maes', nome: 'Dia das Mães' },
  { id: 'namorados', nome: 'Dia dos Namorados' },
  { id: 'junina', nome: 'Festa Junina' },
  { id: 'dia-da-pizza', nome: 'Dia da Pizza' },
  { id: 'pais', nome: 'Dia dos Pais' },
  { id: 'cliente', nome: 'Dia do Cliente' },
  { id: 'criancas', nome: 'Dia das Crianças' },
  { id: 'natal', nome: 'Natal' },
  { id: 'reveillon', nome: 'Réveillon' },
] as const;

/** Nome de qualquer adesivo, comum ou de data. */
export const nomeDoAdesivo = (id: string) => [...ADESIVOS, ...DATAS].find((a) => a.id === id)?.nome ?? id;
export const ehDeData = (id: string) => DATAS.some((d) => d.id === id);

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
  /** Do mais novo ao mais antigo; os das datas trazem o ano da edição. */
  adesivos: Array<{ id: string; pedido: number; em: string; ano?: number }>;
  /** Janela de agora ou a próxima de cada data (AAAA-MM-DD, horário de São Paulo). */
  datas: Array<{ id: string; de: string; ate: string }>;
  trofeus: Array<{ id: IdTrofeu; progresso: number; meta: number; conquistado: boolean }>;
}

export const SEM_FIDELIDADE: Fidelidade = { nome: null, selos: 0, adesivos: [], datas: [], trofeus: [] };

/** Hoje em São Paulo, AAAA-MM-DD. */
export const hojeSP = (agora = new Date()) => new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** "Liberado até 27/12" ou "Volta em 21/12". */
export const textoDaJanela = (j: { de: string; ate: string }, hoje = hojeSP()) => (j.de <= hoje ? `Liberado até ${dm(j.ate)}` : `Volta em ${dm(j.de)}`);
export const imagemDoAdesivo = (id: string) => `/colecao/${id}.webp`;
export const imagemDoTrofeu = (id: string) => `/colecao/trofeu-${id === 'meio-a-meio' ? 'meio-a-meio' : id}.webp`;
