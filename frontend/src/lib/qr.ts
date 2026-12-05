/**
 * Gerador de QR Code (ISO/IEC 18004) para os QR das mesas (MES-001) e do cardápio: modo byte
 * (UTF-8), correção de erros nível M (~15%), versões 1 a 40 e a máscara de menor penalidade.
 * Feito aqui, sem dependência, a partir do algoritmo de referência do padrão.
 */

/** Por versão (índice = versão), nível M: códigos de correção por bloco e número de blocos. */
const ECC_POR_BLOCO = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const BLOCOS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
/** Bits do nível M no campo de formato. */
const NIVEL_M = 0;

export interface Qr {
  tamanho: number;
  /** `escuro(x, y)`: o módulo é preto. */
  escuro: (x: number, y: number) => boolean;
}

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0;

function modulosBrutos(versao: number): number {
  let r = (16 * versao + 128) * versao + 64;
  if (versao >= 2) {
    const n = Math.floor(versao / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (versao >= 7) r -= 36;
  }
  return r;
}
const codigosDeDados = (versao: number) => Math.floor(modulosBrutos(versao) / 8) - (ECC_POR_BLOCO[versao] ?? 0) * (BLOCOS[versao] ?? 0);

// ── Reed-Solomon em GF(256), polinômio 0x11D ──────────────────────────────
export function multiplicar(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}
export function divisor(grau: number): number[] {
  const r = new Array<number>(grau).fill(0);
  r[grau - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = multiplicar(r[j] ?? 0, raiz);
      if (j + 1 < r.length) r[j] = (r[j] ?? 0) ^ (r[j + 1] ?? 0);
    }
    raiz = multiplicar(raiz, 0x02);
  }
  return r;
}
export function resto(dados: number[], div: number[]): number[] {
  const r = div.map(() => 0);
  for (const b of dados) {
    const fator = b ^ (r.shift() ?? 0);
    r.push(0);
    div.forEach((coef, i) => (r[i] = (r[i] ?? 0) ^ multiplicar(coef, fator)));
  }
  return r;
}

function comCorrecao(dados: number[], versao: number): number[] {
  const nBlocos = BLOCOS[versao] ?? 1;
  const eccLen = ECC_POR_BLOCO[versao] ?? 0;
  const brutos = Math.floor(modulosBrutos(versao) / 8);
  const curtos = nBlocos - (brutos % nBlocos);
  const tamCurto = Math.floor(brutos / nBlocos);
  const div = divisor(eccLen);
  const blocos: number[][] = [];
  for (let i = 0, k = 0; i < nBlocos; i++) {
    const dat = dados.slice(k, k + tamCurto - eccLen + (i < curtos ? 0 : 1));
    k += dat.length;
    const ecc = resto(dat, div);
    if (i < curtos) dat.push(0);
    blocos.push(dat.concat(ecc));
  }
  const r: number[] = [];
  for (let i = 0; i < (blocos[0]?.length ?? 0); i++) {
    blocos.forEach((b, j) => {
      // O byte de enchimento dos blocos curtos não entra.
      if (i !== tamCurto - eccLen || j >= curtos) r.push(b[i] ?? 0);
    });
  }
  return r;
}

// ── Montagem ──────────────────────────────────────────────────────────────
export function gerarQr(texto: string): Qr {
  const bytes = [...new TextEncoder().encode(texto)];
  let versao = 1;
  for (; ; versao++) {
    if (versao > 40) throw new Error('Texto longo demais para um QR Code');
    const bitsDaContagem = versao <= 9 ? 8 : 16;
    if (4 + bitsDaContagem + bytes.length * 8 <= codigosDeDados(versao) * 8) break;
  }
  const capacidade = codigosDeDados(versao) * 8;
  const bits: number[] = [];
  const por = (valor: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1);
  };
  por(0b0100, 4);
  por(bytes.length, versao <= 9 ? 8 : 16);
  bytes.forEach((b) => por(b, 8));
  por(0, Math.min(4, capacidade - bits.length));
  por(0, (8 - (bits.length % 8)) % 8);
  for (let p = 0xec; bits.length < capacidade; p ^= 0xec ^ 0x11) por(p, 8);
  const dados: number[] = [];
  for (let i = 0; i < bits.length; i += 8) dados.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

  const tamanho = versao * 4 + 17;
  const mod = Array.from({ length: tamanho }, () => new Array<boolean>(tamanho).fill(false));
  const fixo = Array.from({ length: tamanho }, () => new Array<boolean>(tamanho).fill(false));
  const pinta = (x: number, y: number, escuro: boolean) => {
    (mod[y] as boolean[])[x] = escuro;
    (fixo[y] as boolean[])[x] = true;
  };

  // Linhas de tempo, localizadores, alinhamento, formato (provisório) e versão.
  for (let i = 0; i < tamanho; i++) {
    pinta(6, i, i % 2 === 0);
    pinta(i, 6, i % 2 === 0);
  }
  const localizador = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < tamanho && y >= 0 && y < tamanho) pinta(x, y, d !== 2 && d !== 4);
      }
  };
  localizador(3, 3);
  localizador(tamanho - 4, 3);
  localizador(3, tamanho - 4);
  const posicoes: number[] = [];
  if (versao > 1) {
    const n = Math.floor(versao / 7) + 2;
    const passo = versao === 32 ? 26 : Math.ceil((versao * 4 + 4) / (n * 2 - 2)) * 2;
    posicoes.push(6);
    for (let p = tamanho - 7; posicoes.length < n; p -= passo) posicoes.splice(1, 0, p);
  }
  posicoes.forEach((py, i) =>
    posicoes.forEach((px, j) => {
      const n = posicoes.length;
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) pinta(px + dx, py + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  const formato = (mascara: number) => {
    const d = (NIVEL_M << 3) | mascara;
    let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412;
    for (let i = 0; i <= 5; i++) pinta(8, i, bit(b, i));
    pinta(8, 7, bit(b, 6));
    pinta(8, 8, bit(b, 7));
    pinta(7, 8, bit(b, 8));
    for (let i = 9; i < 15; i++) pinta(14 - i, 8, bit(b, i));
    for (let i = 0; i < 8; i++) pinta(tamanho - 1 - i, 8, bit(b, i));
    for (let i = 8; i < 15; i++) pinta(8, tamanho - 15 + i, bit(b, i));
    pinta(8, tamanho - 8, true);
  };
  formato(0);
  if (versao >= 7) {
    let r = versao;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (versao << 12) | r;
    for (let i = 0; i < 18; i++) {
      const a = tamanho - 11 + (i % 3);
      const c = Math.floor(i / 3);
      pinta(a, c, bit(b, i));
      pinta(c, a, bit(b, i));
    }
  }

  // Dados em zigue-zague, de baixo para cima, em colunas de duas.
  const cod = comCorrecao(dados, versao);
  let i = 0;
  for (let direita = tamanho - 1; direita >= 1; direita -= 2) {
    if (direita === 6) direita = 5;
    for (let v = 0; v < tamanho; v++)
      for (let j = 0; j < 2; j++) {
        const x = direita - j;
        const subindo = ((direita + 1) & 2) === 0;
        const y = subindo ? tamanho - 1 - v : v;
        if (!fixo[y]?.[x] && i < cod.length * 8) {
          (mod[y] as boolean[])[x] = bit(cod[i >>> 3] ?? 0, 7 - (i & 7));
          i++;
        }
      }
  }

  const inverte = (m: number, x: number, y: number) =>
    [(x + y) % 2 === 0, y % 2 === 0, x % 3 === 0, (x + y) % 3 === 0, (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, ((x * y) % 2) + ((x * y) % 3) === 0, (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (((x + y) % 2) + ((x * y) % 3)) % 2 === 0][m];
  const aplicar = (m: number) => {
    for (let y = 0; y < tamanho; y++) for (let x = 0; x < tamanho; x++) if (!fixo[y]?.[x] && inverte(m, x, y)) (mod[y] as boolean[])[x] = !mod[y]?.[x];
  };

  let melhor = 0;
  let menor = Infinity;
  for (let m = 0; m < 8; m++) {
    aplicar(m);
    formato(m);
    const p = penalidade(mod);
    if (p < menor) {
      menor = p;
      melhor = m;
    }
    aplicar(m);
  }
  aplicar(melhor);
  formato(melhor);
  return { tamanho, escuro: (x, y) => !!mod[y]?.[x] };
}

/** Regras de penalidade do padrão: sequências, blocos 2×2, padrões parecidos com o localizador e equilíbrio. */
function penalidade(mod: boolean[][]): number {
  const n = mod.length;
  const at = (x: number, y: number) => !!mod[y]?.[x];
  let p = 0;
  const linha = (get: (i: number) => boolean) => {
    let cor = get(0);
    let corrida = 1;
    const seq: boolean[] = [];
    for (let i = 0; i < n; i++) seq.push(get(i));
    for (let i = 1; i < n; i++) {
      if (get(i) === cor) {
        corrida++;
        if (corrida === 5) p += 3;
        else if (corrida > 5) p++;
      } else {
        cor = get(i);
        corrida = 1;
      }
    }
    // 1:1:3:1:1 com 4 claros de um dos lados.
    const alvo = [true, false, true, true, true, false, true];
    for (let i = 0; i + 7 <= n; i++) {
      if (!alvo.every((v, k) => seq[i + k] === v)) continue;
      const antes = i >= 4 && [1, 2, 3, 4].every((k) => !seq[i - k]);
      const depois = i + 11 <= n && [7, 8, 9, 10].every((k) => !seq[i + k]);
      const borda = i < 4 || i + 11 > n;
      if (antes || depois || borda) p += 40;
    }
  };
  for (let y = 0; y < n; y++) linha((x) => at(x, y));
  for (let x = 0; x < n; x++) linha((y) => at(x, y));
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) if (at(x, y) === at(x + 1, y) && at(x, y) === at(x, y + 1) && at(x, y) === at(x + 1, y + 1)) p += 3;
  let escuros = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (at(x, y)) escuros++;
  const k = Math.ceil(Math.abs(escuros * 20 - n * n * 10) / (n * n)) - 1;
  return p + Math.max(0, k) * 10;
}

/** O QR em SVG, com a margem branca de 4 módulos que os leitores pedem. */
export function qrEmSvg(texto: string, { margem = 4 } = {}): string {
  const q = gerarQr(texto);
  const t = q.tamanho + margem * 2;
  let d = '';
  for (let y = 0; y < q.tamanho; y++) for (let x = 0; x < q.tamanho; x++) if (q.escuro(x, y)) d += `M${x + margem} ${y + margem}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges"><rect width="${t}" height="${t}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
