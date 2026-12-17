import { escapar } from '@/lib/imprimir';
import { qrEmSvg } from '@/lib/qr';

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

const multiline = (s: string) => escapar(s).replace(/\r\n?|\n/g, '<br>');

function detalhesItem(descricao: string, cozinha: boolean) {
  const [nome = '', ...extras] = descricao.split(/\s+\+\s+|,\s+(?=(?:sem )?borda\b)/i);
  const detalhes = extras.map((extra) => {
    const borda = /^borda\b\s*(?:de\s+|:\s*)?/i;
    const texto = borda.test(extra) ? 'BORDA: ' + extra.replace(borda, '') : /^sem borda\b/i.test(extra) ? extra : '+ ' + extra;
    return `<div class="${cozinha ? 'complemento forte' : 'recuo'}">${multiline(texto)}</div>`;
  }).join('');
  return { nome: multiline(nome), detalhes };
}

export function comandaHtml(tipo: TipoComanda, c: Comanda): string {
  // MES-002: a pré-conta vai para a mesa, com valores; não é comanda da cozinha.
  if (tipo === 'pre_conta') {
    const valor = (v: number) => (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    return [
      '<section class="pre-conta"><h1>PRÉ-CONTA</h1>',
      '<div class="centro">Para conferência da mesa</div><hr>',
      `<div class="linha"><span class="grande">${escapar(c.onde)}</span><span>${escapar(c.hora)}</span></div>`,
      '<hr>',
      '<div class="linha forte"><span>Qtd. e produto</span><span>Subtotal</span></div>',
      ...c.itens.map((i) => {
        const { nome, detalhes } = detalhesItem(i.descricao, false);
        return `<div class="item"><div class="linha"><span>${i.quantidade}x ${nome}</span><span>${i.total !== undefined ? valor(i.total) : ''}</span></div>${detalhes}</div>`;
      }),
      '<hr class="dupla">',
      ...(c.totais ?? []).map((t) => `<div class="linha${t.rotulo === 'Total' || t.rotulo === 'Falta' ? ' grande' : ''}"><span>${escapar(t.rotulo)}</span><span>${valor(t.valor)}</span></div>`),
      '<hr>',
      '<div class="centro forte">NÃO COMPROVA PAGAMENTO</div>',
      '<div class="centro">NÃO É DOCUMENTO FISCAL</div></section>',
    ].join('');
  }
  // INT-004 (b): a observação sai numa faixa preta, para a cozinha não passar batido.
  const itens = c.itens
    .map((i) => {
      const { nome, detalhes } = detalhesItem(i.descricao, true);
      const obs = i.observacao?.trim();
      return `<div class="item"><div class="grande">${i.quantidade}x ${nome}</div>${detalhes}${obs ? `<div class="destaque">Obs.: ${multiline(obs)}</div>` : ''}</div>`;
    })
    .join('<hr>');
  return [
    '<section class="cozinha">',
    `<h1>${TITULO[tipo]} #${c.numero}</h1>`,
    `<div class="linha"><span class="grande">${escapar(c.onde)}</span><span>${escapar(c.hora)}</span></div>`,
    c.cliente ? `<div>${escapar(c.cliente)}</div>` : '',
    tipo === 'cancelamento' ? `<div class="aviso">NÃO FAZER</div>` : '',
    c.aviso ? `<div class="aviso">${escapar(c.aviso)}</div>` : '',
    '<hr>',
    itens,
    c.observacao ? `<hr><div class="destaque">Obs. do pedido: ${multiline(c.observacao)}</div>` : '',
    '</section>',
  ].join('');
}

/**
 * Cupom do cliente, não fiscal (C-Q09, INT-004), como o servidor monta (`backend/src/integracoes/cupom.ts`).
 * Valores em centavos.
 */
export interface Cupom {
  restaurante: { nome: string; cnpj: string; endereco: string; telefone: string };
  /** "Pedido #1050" ou "Mesa 7". */
  titulo: string;
  /** Mesa, Balcão, Retirada ou Delivery. */
  tipo: string;
  quando: string;
  cliente: { nome: string; telefone: string | null; endereco: string | null } | null;
  itens: Array<{ quantidade: number; descricao: string; observacao: string | null; total: number }>;
  observacao: string | null;
  totais: Array<{ rotulo: string; valor: number }>;
  pagamentos: Array<{ rotulo: string; valor: number; troco: number }>;
  aReceber: { valor: number; combinado: string | null; levarTroco: number | null } | null;
}

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
/** Nas linhas, o valor sem "R$" (fica mais limpo na bobina); o total leva o "R$". */
const valor = (c: number) => (c < 0 ? '-' : '') + (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const linha = (a: string, b: string, cls = '') => `<div class="linha${cls ? ` ${cls}` : ''}"><span>${escapar(a)}</span><span>${escapar(b)}</span></div>`;

/**
 * INT-004: cupom com cara de nota (sem deixar de dizer que não é fiscal), observações em destaque,
 * QR do cardápio digital e a mensagem fixa no fim. `cardapio` é o endereço do cardápio para o QR.
 */
export function cupomHtml(c: Cupom, cardapio?: string): string {
  const r = c.restaurante;
  const delivery = c.tipo === 'Delivery';
  return [
    `<h1>${escapar(r.nome || 'Dois Corações')}</h1>`,
    r.cnpj ? `<div class="centro">CNPJ ${escapar(r.cnpj)}</div>` : '',
    r.endereco ? `<div class="centro">${escapar(r.endereco)}</div>` : '',
    r.telefone ? `<div class="centro">Tel. ${escapar(r.telefone)}</div>` : '',
    '<hr class="dupla">',
    '<div class="centro forte">CUPOM NÃO FISCAL</div>',
    linha(c.titulo.toUpperCase(), c.tipo.toUpperCase(), 'grande'),
    `<div>${escapar(c.quando)}</div>`,
    ...(c.cliente
      ? [
          '<hr><h2>Cliente</h2>',
          `<div class="forte">${escapar(c.cliente.nome)}</div>`,
          c.cliente.telefone ? `<div>Tel. ${escapar(c.cliente.telefone)}</div>` : '',
          c.cliente.endereco ? `<div>${escapar(c.cliente.endereco)}</div>` : '',
        ]
      : []),
    '<hr>',
    linha('QTD  ITEM', 'VALOR', 'forte pequeno'),
    ...c.itens.map(
      (i) => `<div class="item">${linha(`${i.quantidade}x ${i.descricao}`, valor(i.total))}${i.observacao ? `<div class="destaque">Obs.: ${escapar(i.observacao)}</div>` : ''}</div>`,
    ),
    c.observacao ? `<div class="destaque">Obs. do pedido: ${escapar(c.observacao)}</div>` : '',
    '<hr>',
    ...c.totais.map((t, k) => (k === c.totais.length - 1 ? linha(t.rotulo.toUpperCase(), reais(t.valor), 'total') : linha(t.rotulo, valor(t.valor)))),
    ...(c.pagamentos.length
      ? ['<hr><h2>Pagamento</h2>', ...c.pagamentos.flatMap((p) => [linha(p.rotulo, valor(p.valor)), p.troco > 0 ? linha('Troco', valor(p.troco), 'recuo forte') : ''])]
      : []),
    ...(c.aReceber
      ? [
          `<div class="aviso">${delivery ? 'A RECEBER NA ENTREGA' : 'FALTA RECEBER'}<div class="total">${reais(c.aReceber.valor)}</div></div>`,
          c.aReceber.combinado ? `<div>Combinado: ${escapar(c.aReceber.combinado)}</div>` : '',
          c.aReceber.levarTroco ? linha('Levar de troco', reais(c.aReceber.levarTroco), 'grande') : '',
        ]
      : []),
    ...(cardapio
      ? ['<hr>', `<div class="qr" data-qr="${escapar(cardapio)}">${qrEmSvg(cardapio, { margem: 2 })}</div>`, '<div class="centro forte">Peça pelo nosso cardápio digital</div>', `<div class="centro pequeno link-cardapio">${escapar(enderecoLegivel(cardapio))}</div>`]
      : []),
    '<hr class="dupla">',
    '<div class="centro forte">NÃO É DOCUMENTO FISCAL</div>',
    '<div class="centro grande">Obrigado pela preferência!</div>',
    '<div class="centro grande">Volte sempre.</div>',
  ].join('');
}

/** "https://xn--...com/cardapio" → "restaurantepizzaria2corações.com/cardapio", para ler no papel. */
export function enderecoLegivel(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.split('.').map(rotuloUnicode).join('.') + (u.pathname === '/' ? '' : u.pathname);
  } catch {
    return url;
  }
}

/** Decodifica um rótulo "xn--" do domínio (Punycode, RFC 3492); os outros passam como estão. */
function rotuloUnicode(rotulo: string): string {
  if (!rotulo.startsWith('xn--')) return rotulo;
  const entrada = rotulo.slice(4);
  const fim = entrada.lastIndexOf('-');
  const saida = fim > 0 ? [...entrada.slice(0, fim)] : [];
  let n = 128;
  let i = 0;
  let bias = 72;
  for (let pos = fim > 0 ? fim + 1 : 0; pos < entrada.length; ) {
    const antigo = i;
    for (let w = 1, k = 36; ; k += 36) {
      const c = entrada.charCodeAt(pos++);
      const d = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : 36;
      if (d >= 36 || Number.isNaN(c)) return rotulo;
      i += d * w;
      const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
      if (d < t) break;
      w *= 36 - t;
    }
    const tam = saida.length + 1;
    let delta = antigo === 0 ? Math.floor((i - antigo) / 700) : (i - antigo) >> 1;
    delta += Math.floor(delta / tam);
    let k = 0;
    for (; delta > 455; k += 36) delta = Math.floor(delta / 35);
    bias = k + Math.floor((36 * delta) / (delta + 38));
    n += Math.floor(i / tam);
    i %= tam;
    saida.splice(i++, 0, String.fromCodePoint(n));
  }
  return saida.join('');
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
