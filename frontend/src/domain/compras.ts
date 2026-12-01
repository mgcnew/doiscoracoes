/** Compra com nota fiscal: conferência de itens recebidos. */

export interface NoteItem {
  id: string;
  nome: string;
  unidade: string;
  qNota: number;
  preco: number;
  /** Produto do estoque vinculado ("" = item novo). */
  vinculo: string;
  estoqueAtual: number;
  /** Quantidade recebida sugerida pelo design (quando difere da nota). */
  recebidoInicial?: number;
}

export interface Shortage {
  nome: string;
  falta: number;
  valor: number;
}

export function conferir(items: NoteItem[], recebido: Record<string, number>, criados: Record<string, boolean>) {
  let pendentes = 0;
  const faltas: Shortage[] = [];
  let sobras = 0;
  for (const i of items) {
    if (!i.vinculo && !criados[i.id]) pendentes++;
    const r = recebido[i.id] ?? i.qNota;
    if (r < i.qNota) faltas.push({ nome: i.vinculo || i.nome, falta: i.qNota - r, valor: Math.round((i.qNota - r) * i.preco * 100) / 100 });
    if (r > i.qNota) sobras++;
  }
  const unidades = items.reduce((t, i) => t + (recebido[i.id] ?? i.qNota), 0);
  return { pendentes, faltas, sobras, unidades, podeSeguir: pendentes === 0 };
}

export const totalNota = (items: NoteItem[]) => Math.round(items.reduce((t, i) => t + i.qNota * i.preco * 100, 0)) / 100;

export interface ParcelaNota {
  id: string;
  label: string;
  venc: string;
  /** dd/mm/aaaa */
  data: string;
  valor: number;
}

/** Nota fiscal eletrônica em conferência. */
export interface NotaFiscal {
  numero: string;
  fornecedor: string;
  emitida: string;
  chegou: string;
  parcelas: ParcelaNota[];
  categoria: string;
  itens: NoteItem[];
}
