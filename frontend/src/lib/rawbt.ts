/**
 * INT-006 (b): a impressão do PDV direto pelo RawBT, sem a janela do Android. O mesmo HTML das
 * telas (comanda, pré-conta, cupom, comprovantes) vira texto da impressora térmica (ESC/POS), na
 * largura da bobina: 32 caracteres em 58 mm, 48 em 80 mm.
 *
 * O HTML vem dos nossos próprios montadores, com as classes de `imprimir.ts`: `h1`, `h2`, `hr`,
 * `.linha` (texto à esquerda e valor à direita), `.centro`, `.forte`, `.grande`, `.total`,
 * `.destaque` (faixa preta), `.aviso`, `.recuo`, `.obs` e `.qr` com `data-qr` (o endereço do QR).
 */

interface No {
  tag: string;
  classes: Set<string>;
  attrs: Record<string, string>;
  filhos: Array<No | string>;
}

const VAZIAS = new Set(['hr', 'br', 'img', 'meta', 'input']);
const BLOCOS = new Set(['div', 'p', 'h1', 'h2', 'h3', 'section', 'article', 'header', 'footer', 'ul', 'ol', 'li', 'table', 'tr', 'hr', 'br']);

function entidades(t: string): string {
  return t
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Uma árvore simples do HTML (só o que os nossos montadores usam), sem depender do navegador. */
function arvore(html: string): No {
  const raiz: No = { tag: 'raiz', classes: new Set(), attrs: {}, filhos: [] };
  const pilha: No[] = [raiz];
  const re = /<!--[\s\S]*?-->|<\/?([a-zA-Z][\w-]*)([^>]*)>|([^<]+)/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const atual = pilha[pilha.length - 1] ?? raiz;
    if (m[3] !== undefined) {
      atual.filhos.push(entidades(m[3]));
      continue;
    }
    if (!m[1]) continue;
    const tag = m[1].toLowerCase();
    if (m[0].startsWith('</')) {
      const i = pilha.map((n) => n.tag).lastIndexOf(tag);
      if (i > 0) pilha.length = i;
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const [, nome = '', valor = ''] of (m[2] ?? '').matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)) attrs[nome.toLowerCase()] = entidades(valor);
    const no: No = { tag, classes: new Set((attrs.class ?? '').split(/\s+/).filter(Boolean)), attrs, filhos: [] };
    atual.filhos.push(no);
    if (!VAZIAS.has(tag) && !m[0].endsWith('/>')) pilha.push(no);
  }
  return raiz;
}

function texto(n: No | string): string {
  if (typeof n === 'string') return n;
  if (n.tag === 'svg' || n.tag === 'style') return '';
  if (n.tag === 'br') return ' ';
  return n.filhos.map(texto).join('');
}

const limpo = (t: string) => t.replace(/\s+/g, ' ').trim();

// ── Bytes ──────────────────────────────────────────────────────────────────

const ESC = 0x1b;
const GS = 0x1d;

/** Página de código 850 (ESC t 2): os acentos do português que a térmica entende. */
const CP850: Record<string, number> = {
  Ç: 0x80, ü: 0x81, é: 0x82, â: 0x83, ä: 0x84, à: 0x85, ç: 0x87, ê: 0x88, ë: 0x89, è: 0x8a, ï: 0x8b, î: 0x8c, ì: 0x8d, Ä: 0x8e,
  É: 0x90, ô: 0x93, ö: 0x94, ò: 0x95, û: 0x96, ù: 0x97, Ö: 0x99, Ü: 0x9a, á: 0xa0, í: 0xa1, ó: 0xa2, ú: 0xa3, ñ: 0xa4, Ñ: 0xa5,
  ª: 0xa6, º: 0xa7, Á: 0xb5, Â: 0xb6, À: 0xb7, ã: 0xc6, Ã: 0xc7, Ê: 0xd2, Í: 0xd6, Ó: 0xe0, Ô: 0xe2, õ: 0xe4, Õ: 0xe5, Ú: 0xe9, '°': 0xf8,
};
const TROCAS: Record<string, string> = { '\u2013': '-', '\u2014': '-', '\u00b7': '.', '\u2022': '*', '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2026': '...', '\u00a0': ' ', '\u202f': ' ' };

function bytesDoTexto(t: string): number[] {
  const saida: number[] = [];
  for (const c of t) {
    const cp = c.codePointAt(0) ?? 63;
    if (cp >= 32 && cp < 127) saida.push(cp);
    else if (CP850[c] !== undefined) saida.push(CP850[c]);
    else if (TROCAS[c]) saida.push(...bytesDoTexto(TROCAS[c]));
    else {
      const base = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').codePointAt(0) ?? 63;
      saida.push(base >= 32 && base < 127 ? base : 63);
    }
  }
  return saida;
}

interface Estilo {
  cozinha?: boolean;
  preConta?: boolean;
  alinhar: 0 | 1 | 2;
  negrito: boolean;
  alto: boolean;
  largo: boolean;
  inverso: boolean;
  recuo: number;
  maiusculas: boolean;
}

const BASE: Estilo = { alinhar: 0, negrito: false, alto: false, largo: false, inverso: false, recuo: 0, maiusculas: false };

/** Quebra o texto em linhas de até `largura` caracteres, sem cortar palavras quando dá. */
function quebrar(t: string, largura: number): string[] {
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of t.split(' ')) {
    if (!palavra) continue;
    if (!atual) atual = palavra;
    else if ((atual + ' ' + palavra).length <= largura) atual += ' ' + palavra;
    else {
      linhas.push(atual);
      atual = palavra;
    }
    while (atual.length > largura) {
      linhas.push(atual.slice(0, largura));
      atual = atual.slice(largura);
    }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

type Ajustes = Partial<Pick<import('./perfisImpressao').Perfil, 'simples' | 'compacto' | 'espacado' | 'compativel' | 'modelo'>>;
class Saida {
  bytes: number[] = [ESC, 0x40, ESC, 0x74, 2];
  readonly colunas: number;
  readonly ajustes: Ajustes;
  constructor(colunas: number, ajustes: Ajustes) {
    this.ajustes = ajustes;
    if (ajustes.compativel) this.bytes = [ESC, 0x40];
    if (ajustes.simples) this.bytes = [];
    this.colunas = colunas;
  }

  private estilo(e: Estilo) {
    if (this.ajustes.simples) return;
    // A letra dupla ocupa 48 pontos. Reserve mais 12 para não encostar na linha seguinte.
    if (e.cozinha) this.bytes.push(ESC, 0x33, e.alto ? 60 : 36);
    this.bytes.push(ESC, 0x61, e.alinhar, ESC, 0x45, e.negrito ? 1 : 0, GS, 0x21, (e.largo ? 0x10 : 0) | (e.alto ? 0x01 : 0), GS, 0x42, e.inverso ? 1 : 0);
  }

  espaco(pontos: number) {
    if (this.ajustes.simples) this.bytes.push(10);
    else this.bytes.push(ESC, 0x4a, pontos);
  }

  private crua(t: string) {
    const linha = this.ajustes.simples || this.ajustes.compativel
      ? Array.from(t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), c => TROCAS[c] ?? c).join('').replace(/[^ -~]/g, '?')
      : t;
    this.bytes.push(...bytesDoTexto(linha), 0x0a);
    if (this.ajustes.espacado) this.bytes.push(10);
  }

  /** Texto corrido, quebrado na largura (metade das colunas com a letra larga). */
  texto(t: string, e: Estilo) {
    const s = limpo(e.maiusculas ? t.toLocaleUpperCase('pt-BR') : t);
    if (!s) return;
    const largura = Math.max(1, Math.floor(this.colunas / (e.largo ? 2 : 1)) - e.recuo - (e.inverso ? 2 : 0));
    this.estilo(e);
    for (const l of quebrar(s, largura)) this.crua(' '.repeat(e.recuo) + (e.inverso ? ` ${l} ` : l));
    this.estilo(BASE);
  }

  /** Texto à esquerda e valor à direita na mesma linha; o texto longo quebra e o valor vai na última. */
  colunasDuplas(esq: string, dir: string, e: Estilo) {
    const largura = Math.floor(this.colunas / (e.largo ? 2 : 1)) - e.recuo;
    const a = limpo(e.maiusculas ? esq.toLocaleUpperCase('pt-BR') : esq);
    const b = limpo(dir);
    if (largura - b.length < 9) {
      this.texto(a, e);
      this.texto(b, { ...e, alinhar: 2 });
      return;
    }
    const linhas = quebrar(a, largura - b.length - 1);
    if (linhas.length === 0) linhas.push('');
    this.estilo({ ...e, alinhar: 0 });
    linhas.forEach((l, i) => {
      const ultima = i === linhas.length - 1;
      this.crua(' '.repeat(e.recuo) + (ultima ? l + ' '.repeat(Math.max(1, largura - l.length - b.length)) + b : l));
    });
    this.estilo(BASE);
  }

  traco(duplo: boolean, cozinha = false) {
    if (cozinha && !this.ajustes.simples) this.bytes.push(ESC, 0x33, 30);
    this.estilo(BASE);
    this.crua((duplo ? '=' : '-').repeat(this.colunas));
  }

  /** QR pela própria impressora (GS ( k), centralizado. */
  qr(dados: string) {
    if (this.ajustes.simples) return this.texto(dados, BASE);
    const d = bytesDoTexto(dados);
    const n = d.length + 3;
    this.bytes.push(ESC, 0x61, 1);
    this.bytes.push(GS, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0);
    this.bytes.push(GS, 0x28, 0x6b, 3, 0, 0x31, 0x43, this.colunas <= 32 ? 5 : 6);
    this.bytes.push(GS, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31);
    this.bytes.push(GS, 0x28, 0x6b, n & 0xff, n >> 8, 0x31, 0x50, 0x30, ...d);
    this.bytes.push(GS, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30, 0x0a);
    this.bytes.push(ESC, 0x61, 0);
  }

  /** Sobra para o corte não pegar a última linha, e o corte (onde houver guilhotina). */
  fim(corte = true): Uint8Array {
    if (this.ajustes.simples) return Uint8Array.from([...this.bytes, 10, 10, 10, 10]);
    this.bytes.push(ESC, 0x64, 4);
    if (corte) this.bytes.push(GS, 0x56, 0x42, 0);
    return Uint8Array.from(this.bytes);
  }
}

function estiloDe(no: No, pai: Estilo): Estilo {
  const c = no.classes;
  const e: Estilo = { ...pai };
  if (c.has('cozinha')) e.cozinha = true;
  if (c.has('pre-conta')) e.preConta = true;
  if (c.has('complemento')) Object.assign(e, { largo: false, alto: true });
  if (e.cozinha && c.has('item')) Object.assign(e, { largo: true, alto: true, negrito: true });
  if (no.tag === 'h1') Object.assign(e, { alinhar: 1, negrito: true, alto: true, largo: true, maiusculas: true });
  if (no.tag === 'h2') Object.assign(e, { negrito: true, maiusculas: true });
  if (no.tag === 'strong' || no.tag === 'b') e.negrito = true;
  if (c.has('centro')) e.alinhar = 1;
  if (c.has('forte')) e.negrito = true;
  if (c.has('grande')) Object.assign(e, { negrito: true, alto: true });
  if (c.has('total')) Object.assign(e, { negrito: true, alto: true, largo: true });
  if (c.has('destaque')) Object.assign(e, { negrito: true, inverso: true, maiusculas: true });
  if (e.cozinha && c.has('destaque')) Object.assign(e, { alto: true, largo: false });
  if (c.has('aviso')) Object.assign(e, { negrito: true, alinhar: 1 });
  if (c.has('recuo') || c.has('obs')) e.recuo = pai.recuo + 2;
  if (c.has('obs')) e.negrito = true;
  return e;
}

function blocoDe(n: No | string): boolean {
  return typeof n !== 'string' && (BLOCOS.has(n.tag) || n.classes.has('linha') || n.classes.has('qr'));
}

function desenhar(no: No, pai: Estilo, s: Saida): void {
  // Remover acentos do domínio mudaria o endereço. O QR mantém a URL original.
  if (no.classes.has('link-cardapio') && (s.ajustes.compativel || s.ajustes.simples)) return;
  if (no.tag === 'svg' || no.tag === 'style') return;
  if (no.tag === 'hr') {
    if (pai.cozinha) s.espaco(14);
    s.traco(no.classes.has('dupla'), pai.cozinha);
    if (pai.cozinha) s.espaco(18);
    return;
  }
  const e = estiloDe(no, pai);
  // No M10 Pro a altura dupla isolada pode alargar as letras e cortar palavras.
  if (s.ajustes.modelo === 'elgin' && !e.largo) e.alto = false;
  if (s.ajustes.compacto || s.ajustes.simples) e.alto = e.largo = false;
  if (e.cozinha && no.classes.has('destaque')) s.espaco(10);
  if (e.preConta && (no.classes.has('item') || no.classes.has('grande'))) s.espaco(16);
  if (no.classes.has('qr')) {
    if (no.attrs['data-qr']) s.qr(no.attrs['data-qr']);
    return;
  }
  if (no.classes.has('linha')) {
    const partes = no.filhos.filter((f) => typeof f !== 'string' || f.trim());
    const esq = partes.length > 1 ? partes.slice(0, -1).map(texto).join(' ') : texto(partes[0] ?? '');
    const ultimo = partes[partes.length - 1];
    const dir = partes.length > 1 && ultimo !== undefined ? texto(ultimo) : '';
    // A classe do primeiro trecho (ex.: "grande" na mesa) vale para a linha toda.
    const primeiro = partes[0];
    const est = typeof primeiro === 'string' || !primeiro ? e : estiloDe(primeiro, e);
    if (s.ajustes.modelo === 'elgin' && !est.largo) est.alto = false;
    if (s.ajustes.compacto || s.ajustes.simples) est.alto = est.largo = false;
    return s.colunasDuplas(esq, dir, est);
  }
  const aviso = no.classes.has('aviso');
  if (aviso) s.traco(false, e.cozinha);
  // Texto corrido até o próximo bloco; cada bloco filho desenha o seu.
  let corrido = '';
  const soltar = () => {
    s.texto(corrido, e);
    corrido = '';
  };
  for (const f of no.filhos) {
    if (blocoDe(f)) {
      soltar();
      if (typeof f !== 'string' && f.tag === 'br') continue;
      desenhar(f as No, e, s);
    } else corrido += typeof f === 'string' ? f : texto(f);
  }
  soltar();
  if (e.cozinha && no.tag === 'h1') s.espaco(20);
  if (aviso) s.traco(false, e.cozinha);
}

/** O HTML de uma impressão em bytes ESC/POS, para `colunas` caracteres por linha. */
export function htmlParaEscPos(html: string, colunas: number, corte = true, ajustes: Ajustes = {}): Uint8Array {
  const s = new Saida(colunas, ajustes);
  desenhar(arvore(html), BASE, s);
  return s.fim(corte);
}

export function base64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function enviarAndroid(dados: string, agente: string, navegar: (url: string) => void,
  impressora?: { postMessage: (dados: string) => void }) {
  if (impressora) return impressora.postMessage(dados);
  // WebViews antigos sem WebMessageListener usam uma rota privada do APK.
  if (/DoisCoracoesAndroid\//.test(agente) && !/DoisCoracoesAndroid\/0\.2\b/.test(agente)) {
    return navegar('dc-imprimir:' + dados);
  }
  // Compatibilidade com o navegador e com o interceptador do piloto 0.2.
  navegar(`intent:base64,${dados}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`);
}

export async function imprimirNoRawbt(html: string, colunas: number, perfil?: import('./perfisImpressao').Perfil): Promise<void> {
  const via = htmlParaEscPos(html, colunas, perfil?.corte, perfil);
  const lote = new Uint8Array(via.length * (perfil?.vias ?? 1));
  for (let i = 0; i < lote.length; i += via.length) lote.set(via, i);
  const dados = base64(lote);
  const ponte = (window as Window & { ImpressoraDC?: { postMessage: (dados: string) => void } }).ImpressoraDC;
  enviarAndroid(dados, navigator.userAgent, url => { window.location.href = url; }, ponte);
  await new Promise((r) => setTimeout(r, 300));
}
