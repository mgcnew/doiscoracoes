import { escapar } from '@/lib/imprimir';

/** Comanda para a cozinha (INT-003), como o backend guarda na fila de impressão. */
export interface Comanda {
  numero: number;
  onde: string;
  cliente: string | null;
  hora: string;
  itens: Array<{ quantidade: number; descricao: string; observacao: string | null; /** Pré-conta: valor da linha, em centavos. */ total?: number }>;
  observacao: string | null;
  aviso: string | null;
  /** MES-002: pré-conta da mesa (centavos). */
  totais?: Array<{ rotulo: string; valor: number }>;
}

export type TipoComanda = 'novo' | 'acrescimo' | 'cancelamento' | 'mudanca_mesa' | 'alteracao' | 'pre_conta';

const TITULO: Record<TipoComanda, string> = { novo: 'PEDIDO', acrescimo: 'ACRÉSCIMO', cancelamento: 'CANCELAMENTO', mudanca_mesa: 'MUDOU DE MESA', alteracao: 'ALTERAÇÃO', pre_conta: 'PRÉ-CONTA' };

export function comandaHtml(tipo: TipoComanda, c: Comanda): string {
  // MES-002: a pré-conta vai para a mesa, com valores; não é comanda da cozinha.
  if (tipo === 'pre_conta') {
    const valor = (v: number) => (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    return [
      `<h1>PRÉ-CONTA</h1>`,
      `<div class="linha"><span class="grande">${escapar(c.onde)}</span><span>${escapar(c.hora)}</span></div>`,
      '<hr>',
      ...c.itens.map((i) => `<div class="linha"><span>${i.quantidade}x ${escapar(i.descricao)}</span><span>${i.total !== undefined ? valor(i.total) : ''}</span></div>`),
      '<hr>',
      ...(c.totais ?? []).map((t) => `<div class="linha${t.rotulo === 'Total' || t.rotulo === 'Falta' ? ' grande' : ''}"><span>${escapar(t.rotulo)}</span><span>${valor(t.valor)}</span></div>`),
      '<hr>',
      '<div class="centro">NÃO É DOCUMENTO FISCAL</div>',
    ].join('');
  }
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

/** Comprovante de acerto do entregador (FIN-046): o período inteiro, sem apagar nada. Valores em centavos. */
export interface ComprovanteAcerto {
  restaurante: string;
  entregador: string;
  desde: string;
  ate: string | null;
  entregas: Array<{ numero: number; cliente: string; remuneracao: number }>;
  remuneracao: { entregas: number; ajustes: Array<{ motivo: string; valor: number }>; devida: number; paga: number; aPagar: number };
  repasses: Array<{ quando: string; meio: string; valor: number }>;
  fundo: Array<{ quando: string; tipo: 'entrega' | 'devolucao'; valor: number }>;
  pendente: number;
  justificativa: string | null;
}

export function comprovanteAcertoHtml(c: ComprovanteAcerto): string {
  const linha = (a: string, b: string, cls = '') => `<div class="linha${cls}"><span>${escapar(a)}</span><span>${escapar(b)}</span></div>`;
  return [
    `<h1>${escapar(c.restaurante)}</h1>`,
    '<div class="centro grande">ACERTO DO ENTREGADOR</div>',
    `<div class="centro">${escapar(c.entregador)}</div>`,
    `<div class="centro">${escapar(c.desde)}${c.ate ? ` até ${escapar(c.ate)}` : ' (em aberto)'}</div>`,
    '<hr><h2>Entregas</h2>',
    ...c.entregas.map((e) => linha(`#${e.numero} ${e.cliente}`, reais(e.remuneracao))),
    c.entregas.length ? '' : '<div>Nenhuma entrega concluída.</div>',
    '<hr><h2>Remuneração</h2>',
    linha('Pelas entregas', reais(c.remuneracao.entregas)),
    ...c.remuneracao.ajustes.map((a) => linha(`Ajuste: ${a.motivo}`, reais(a.valor))),
    linha('Devida', reais(c.remuneracao.devida)),
    linha('Paga', reais(c.remuneracao.paga)),
    linha('A pagar', reais(c.remuneracao.aPagar), ' grande'),
    c.repasses.length ? '<hr><h2>Repasses ao restaurante</h2>' : '',
    ...c.repasses.map((r) => linha(`${r.quando} ${r.meio}`, reais(r.valor))),
    c.fundo.length ? '<hr><h2>Fundo de troco</h2>' : '',
    ...c.fundo.map((f) => linha(`${f.quando} ${f.tipo === 'entrega' ? 'levou' : 'devolveu'}`, reais(f.valor))),
    '<hr>',
    linha('Pendente deste período', reais(c.pendente), ' grande'),
    c.justificativa ? `<div>Obs.: ${escapar(c.justificativa)}</div>` : '',
    '<hr>',
    '<div>Entregador: ____________________</div>',
    '<div>Acerto: ________________________</div>',
  ].join('');
}
