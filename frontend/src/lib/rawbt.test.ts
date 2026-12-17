import { describe, expect, it } from 'vitest';
import { comandaHtml, cupomHtml } from '@/domain/impressao';
import { enviarAndroid, htmlParaEscPos } from './rawbt';

describe('saída Android', () => {
  it('envia uma vez pela ponte nativa sem abrir outro app', () => {
    const envios: string[] = [];
    enviarAndroid('YWJj', 'DoisCoracoesAndroid/0.3', () => { throw Error('navegação'); },
      { postMessage: dados => envios.push(dados) });
    expect(envios).toEqual(['YWJj']);
  });
  it('usa a rota privada no WebView antigo e conserva o RawBT no navegador', () => {
    const urls: string[] = [];
    for (const agente of ['DoisCoracoesAndroid/0.3', 'Android Chrome']) enviarAndroid('YWJj', agente, url => urls.push(url));
    expect(urls[0]).toBe('dc-imprimir:YWJj');
    expect(urls[1]).toContain('package=ru.a402d.rawbtprinter');
  });
});

/** As linhas de texto impressas, sem os comandos (ESC/GS e os bytes deles). */
function linhas(bytes: Uint8Array): string[] {
  const out: string[] = [];
  let atual = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] ?? 0;
    if (b === 0x1b || b === 0x1d) {
      const cmd = bytes[i + 1];
      if (b === 0x1d && cmd === 0x28) i += 4 + (bytes[i + 3] ?? 0) + ((bytes[i + 4] ?? 0) << 8);
      else if (b === 0x1b && cmd === 0x40) i += 1;
      else if (b === 0x1d && cmd === 0x56) i += 3;
      else i += 2;
      continue;
    }
    if (b === 0x0a) {
      out.push(atual);
      atual = '';
    } else atual += b === 0x82 ? 'é' : b === 0xc7 ? 'Ã' : String.fromCharCode(b);
  }
  return out;
}

const comanda = comandaHtml('novo', {
  numero: 1050,
  onde: 'Mesa 7',
  cliente: null,
  hora: '20h41',
  itens: [{ quantidade: 1, descricao: 'Pizza grande meio Calabresa, meio Portuguesa, borda Catupiry', observacao: 'sem cebola' }],
  observacao: 'Cliente com pressa',
  aviso: null,
});

describe('impressão direta pelo RawBT (INT-006)', () => {
  it.each([32, 48])('separa borda e observações e preserva os valores em %i colunas', (largura) => {
    const dados = {
      numero: 8, onde: 'Mesa 3', cliente: null, hora: '21h', aviso: null, observacao: null,
      itens: [{ quantidade: 2, descricao: 'Pizza ' + 'a'.repeat(60) + ' + Borda de Catupiry + Bacon', observacao: 'sem sal\nsem cebola', total: 12000 }],
      totais: [{ rotulo: 'Total', valor: 12000 }, { rotulo: 'Falta', valor: 10000 }],
    };
    const cozinha = linhas(htmlParaEscPos(comandaHtml('novo', dados), largura));
    expect(cozinha.map(l => l.trim())).toEqual(expect.arrayContaining(['BORDA: Catupiry', '+ Bacon', 'OBS.: SEM SAL', 'SEM CEBOLA']));
    const mesa = linhas(htmlParaEscPos(comandaHtml('pre_conta', dados), largura));
    expect(mesa.join(' ')).toMatch(/Falta +R\$ 100,00/);
    for (const linha of [...mesa, ...cozinha]) expect(linha.length).toBeLessThanOrEqual(largura);
  });

  it.each([32, 48])('separa pratos e reserva espaço para a letra dupla em %i colunas', (largura) => {
    const html = comandaHtml('novo', {
      numero: 7, onde: 'Mesa 2', cliente: null, hora: '19h', aviso: null, observacao: null,
      itens: [
        { quantidade: 2, descricao: 'Pizza grande de calabresa com catupiry', observacao: 'sem cebola e sem azeitona na metade esquerda' },
        { quantidade: 1, descricao: 'Suco', observacao: null },
      ],
    });
    const bytes = htmlParaEscPos(html, largura);
    const texto = linhas(bytes);
    const traco = '-'.repeat(largura);
    expect(texto.filter(l => l === traco)).toHaveLength(2);
    const prato = texto.slice(texto.indexOf(traco) + 1, texto.findIndex(l => l.includes('OBS.:')));
    expect(prato.join(' ')).toBe('2x Pizza grande de calabresa com catupiry');
    for (const linha of prato) expect(linha.length).toBeLessThanOrEqual(largura / 2);
    for (const linha of texto) expect(linha.length).toBeLessThanOrEqual(largura);
    expect(texto.at(-1)).toBe('1x Suco');
    expect(Array.from(bytes).join(',')).toContain('27,51,60');
    expect(Array.from(bytes).join(',')).toContain('27,74,18');
  });

  it('cabe na bobina de 58 mm: nenhuma linha passa de 32 caracteres', () => {
    for (const l of linhas(htmlParaEscPos(comanda, 32))) expect(l.length).toBeLessThanOrEqual(32);
    for (const l of linhas(htmlParaEscPos(comanda, 48))) expect(l.length).toBeLessThanOrEqual(48);
  });

  it('título, mesa e hora na mesma linha, observação em faixa preta e em maiúsculas', () => {
    const b = htmlParaEscPos(comanda, 32);
    const l = linhas(b);
    expect(l).toContain('PEDIDO #1050');
    expect(l.find((x) => x.startsWith('Mesa 7'))).toMatch(/^Mesa 7 +20h41$/);
    expect(l.some((x) => x.includes('OBS.: SEM CEBOLA'))).toBe(true);
    // GS B 1: letra clara em fundo preto.
    expect(Array.from(b).join(',')).toContain([0x1d, 0x42, 1].join(','));
  });

  it('acentos na página 850 e o QR do cardápio pela própria impressora', () => {
    const cupom = cupomHtml(
      {
        restaurante: { nome: 'Dois Corações', cnpj: '', endereco: '', telefone: '' },
        titulo: 'Pedido #7',
        tipo: 'Balcão',
        quando: '12/12 20h10',
        cliente: null,
        itens: [{ quantidade: 2, descricao: 'Café', observacao: null, total: 1000 }],
        observacao: null,
        totais: [{ rotulo: 'Total', valor: 1000 }],
        pagamentos: [],
        aReceber: null,
      },
      'https://exemplo.com/cardapio',
    );
    const b = htmlParaEscPos(cupom, 32);
    expect(Array.from(b.slice(0, 5))).toEqual([0x1b, 0x40, 0x1b, 0x74, 2]);
    expect(b.includes(0xe4) || b.includes(0xc7)).toBe(true); // "ÇÕ" do nome em maiúsculas
    expect(linhas(b).find((x) => x.startsWith('2x Caf'))).toMatch(/^2x Café +10,00$/);
    const qr = Array.from(b).join(',');
    expect(qr).toContain([0x1d, 0x28, 0x6b].join(','));
    expect(new TextDecoder().decode(b)).toContain('https://exemplo.com/cardapio');
  });
});
