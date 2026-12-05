import { describe, expect, it } from 'vitest';
import { divisor, gerarQr, multiplicar, resto } from './qr';

describe('QR Code (MES-001)', () => {
  it('correção de erros: o exemplo "HELLO WORLD" 1-M do padrão', () => {
    const dados = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(resto(dados, divisor(10))).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });

  it('o código completo zera nas raízes do gerador', () => {
    const dados = Array.from({ length: 30 }, (_, i) => (i * 37 + 11) & 0xff);
    const ecc = resto(dados, divisor(18));
    const codigo = [...dados, ...ecc];
    let raiz = 1;
    for (let i = 0; i < 18; i++) {
      // Horner: avaliar o polinômio na raiz α^i.
      expect(codigo.reduce((acc, c) => multiplicar(acc, raiz) ^ c, 0)).toBe(0);
      raiz = multiplicar(raiz, 2);
    }
  });

  it('tamanho pela versão; localizadores, linha de tempo e módulo escuro no lugar', () => {
    const url = 'https://doiscoracoes.example.com/mesa/Ab3dEf9hIj0k';
    const q = gerarQr(url);
    expect((q.tamanho - 17) % 4).toBe(0);
    // Localizador de cima à esquerda: borda escura, anel claro, centro escuro.
    expect([q.escuro(0, 0), q.escuro(1, 1), q.escuro(3, 3), q.escuro(7, 7)]).toEqual([true, false, true, false]);
    expect(q.escuro(q.tamanho - 1, 0) && q.escuro(0, q.tamanho - 1)).toBe(true);
    for (let i = 8; i < q.tamanho - 8; i++) expect(q.escuro(i, 6)).toBe(i % 2 === 0);
    expect(q.escuro(8, q.tamanho - 8)).toBe(true);
  });

  it('o formato nas duas cópias é igual e é um formato válido do nível M', () => {
    const q = gerarQr('https://exemplo.test/mesa/abc');
    const n = q.tamanho;
    const a: boolean[] = [];
    for (let i = 0; i <= 5; i++) a.push(q.escuro(8, i));
    a.push(q.escuro(8, 7), q.escuro(8, 8), q.escuro(7, 8));
    for (let i = 9; i < 15; i++) a.push(q.escuro(14 - i, 8));
    const b: boolean[] = [];
    for (let i = 0; i < 8; i++) b.push(q.escuro(n - 1 - i, 8));
    for (let i = 8; i < 15; i++) b.push(q.escuro(8, n - 15 + i));
    expect(a).toEqual(b);
    const valor = a.reduce((t, v, i) => t | (Number(v) << i), 0) ^ 0x5412;
    // Nível M = 00 nos dois bits mais altos dos 5 de dados.
    expect(valor >>> 13).toBe(0);
  });

  it('versão 7 ou mais leva o bloco de versão', () => {
    const q = gerarQr('x'.repeat(130));
    expect(q.tamanho).toBeGreaterThanOrEqual(45);
  });

  it.each([
    ['versão 3, um bloco', 'http://192.168.0.10:5173/mesa/Ab3dEf9hIj0k', 29, 1],
    ['versão 4, dois blocos', 'https://pedidos.doiscoracoes.com.br/mesa/Ab3dEf9hIj0k', 33, 2],
  ])('ida e volta: um leitor simples (%s) lê o texto de volta', (_, texto, tamanho, blocos) => {
    const q = gerarQr(texto);
    const n = q.tamanho;
    expect(n).toBe(tamanho);
    // Áreas fixas das versões 3 e 4, escritas aqui à parte do gerador.
    const fixo = (x: number, y: number) => (x < 9 && y < 9) || (x >= n - 8 && y < 9) || (x < 9 && y >= n - 8) || x === 6 || y === 6 || (Math.abs(x - (n - 7)) <= 2 && Math.abs(y - (n - 7)) <= 2);
    let formato = 0;
    for (let i = 0; i < 15; i++) {
      const [x, y] = i < 6 ? [8, i] : i === 6 ? [8, 7] : i === 7 ? [8, 8] : i === 8 ? [7, 8] : [14 - i, 8];
      if (q.escuro(x, y)) formato |= 1 << i;
    }
    const mascara = ((formato ^ 0x5412) >>> 10) & 7;
    // Máscaras do padrão em linha i, coluna j.
    const m = (i: number, j: number) =>
      [(i + j) % 2, i % 2, j % 3, (i + j) % 3, (Math.floor(i / 2) + Math.floor(j / 3)) % 2, ((i * j) % 2) + ((i * j) % 3), (((i * j) % 2) + ((i * j) % 3)) % 2, (((i * j) % 3) + ((i + j) % 2)) % 2][mascara] === 0;
    const bits: number[] = [];
    let subindo = true;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let k = 0; k < n; k++) {
        const y = subindo ? n - 1 - k : k;
        for (const x of [col, col - 1]) if (!fixo(x, y)) bits.push(Number(q.escuro(x, y) !== m(y, x)));
      }
      subindo = !subindo;
    }
    // Os blocos de mesmo tamanho vêm intercalados byte a byte: desfaz.
    const cod = Array.from({ length: Math.floor(bits.length / 8) }, (_, i) => bits.slice(i * 8, i * 8 + 8));
    const porBloco = Array.from({ length: blocos }, (_, b) => cod.filter((__, i) => i % blocos === b));
    const dadosPorBloco = blocos === 1 ? 44 : 32;
    const dados = porBloco.flatMap((b) => b.slice(0, dadosPorBloco)).flat();
    const ler = (de: number, n2: number) => dados.slice(de, de + n2).reduce((a, b) => (a << 1) | b, 0);
    expect(ler(0, 4)).toBe(0b0100);
    const tam = ler(4, 8);
    const bytes = Array.from({ length: tam }, (_, i) => ler(12 + i * 8, 8));
    expect(new TextDecoder().decode(new Uint8Array(bytes))).toBe(texto);
  });
});
