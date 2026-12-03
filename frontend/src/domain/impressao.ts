import { escapar } from '@/lib/imprimir';

/** Comanda para a cozinha (INT-003), como o backend guarda na fila de impressão. */
export interface Comanda {
  numero: number;
  onde: string;
  cliente: string | null;
  hora: string;
  itens: Array<{ quantidade: number; descricao: string; observacao: string | null }>;
  observacao: string | null;
  aviso: string | null;
}

export type TipoComanda = 'novo' | 'acrescimo' | 'cancelamento' | 'mudanca_mesa';

const TITULO: Record<TipoComanda, string> = { novo: 'PEDIDO', acrescimo: 'ACRÉSCIMO', cancelamento: 'CANCELAMENTO', mudanca_mesa: 'MUDOU DE MESA' };

export function comandaHtml(tipo: TipoComanda, c: Comanda): string {
  const itens = c.itens
    .map((i) => `<div class="grande">${i.quantidade}x ${escapar(i.descricao)}</div>${i.observacao ? `<div class="obs">${escapar(i.observacao)}</div>` : ''}`)
    .join('');
  return [
    `<h1>${TITULO[tipo]} #${c.numero}</h1>`,
    `<div class="linha"><span class="grande">${escapar(c.onde)}</span><span>${escapar(c.hora)}</span></div>`,
    c.cliente ? `<div>${escapar(c.cliente)}</div>` : '',
    tipo === 'cancelamento' ? `<div class="aviso">NÃO FAZER</div>` : '',
    c.aviso ? `<div class="aviso">${escapar(c.aviso)}</div>` : '',
    '<hr>',
    itens,
    c.observacao ? `<hr><div>Obs.: ${escapar(c.observacao)}</div>` : '',
  ].join('');
}

/** Cupom do cliente, não fiscal (C-Q09). Valores em centavos. */
export interface Cupom {
  restaurante: { nome: string; cnpj: string; endereco: string; telefone: string };
  titulo: string;
  quando: string;
  itens: Array<{ descricao: string; total: number }>;
  totais: Array<{ rotulo: string; valor: number }>;
  pagamentos: Array<{ rotulo: string; valor: number }>;
}

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function cupomHtml(c: Cupom): string {
  const r = c.restaurante;
  return [
    `<h1>${escapar(r.nome)}</h1>`,
    r.cnpj ? `<div class="centro">CNPJ ${escapar(r.cnpj)}</div>` : '',
    r.endereco ? `<div class="centro">${escapar(r.endereco)}</div>` : '',
    r.telefone ? `<div class="centro">${escapar(r.telefone)}</div>` : '',
    '<hr>',
    `<div class="centro grande">${escapar(c.titulo)}</div>`,
    `<div class="centro">${escapar(c.quando)}</div>`,
    '<hr>',
    ...c.itens.map((i) => `<div class="linha"><span>${escapar(i.descricao)}</span><span>${reais(i.total)}</span></div>`),
    '<hr>',
    ...c.totais.map((t, k) => `<div class="linha${k === c.totais.length - 1 ? ' grande' : ''}"><span>${escapar(t.rotulo)}</span><span>${reais(t.valor)}</span></div>`),
    c.pagamentos.length ? '<hr>' : '',
    ...c.pagamentos.map((p) => `<div class="linha"><span>${escapar(p.rotulo)}</span><span>${reais(p.valor)}</span></div>`),
    '<hr>',
    '<div class="centro">NÃO É DOCUMENTO FISCAL</div>',
    '<div class="centro">Obrigado e volte sempre!</div>',
  ].join('');
}
