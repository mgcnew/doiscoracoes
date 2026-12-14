import { afterEach, expect, it, vi } from 'vitest';
import { htmlParaEscPos, imprimirNoRawbt } from './rawbt';
import { mapaValido, perfil, setorDoDocumento, type MapaImpressao } from './perfisImpressao';
import { enviarWindows, mapaWindows } from './windows';
import { cupomHtml } from '@/domain/impressao';

const celark = { ...perfil('celark'), fila: 'cupom' };
const tomate = { ...perfil('tomate'), fila: 'MTI', vias: 2 };
const mapa: MapaImpressao = { destinos: { caixa: celark, pizzaria: tomate }, comandas: 'pizzaria', manual: 'escolher' };
const op = { fila: 'cupom', cozinha: 'MTI', vias: 1, corte: true, mapa };
const html = '<section class="cozinha"><h1>Pedido #12</h1><hr><div class="item">Açaí com limão</div></section>';
const corte = String.fromCharCode(29,86,66,0);
afterEach(() => { vi.unstubAllGlobals(); });

it('preserva as letras, o troco e o QR do cupom de retirada no Elgin', () => {
  const url = 'https://xn--restaurantepizzaria2coraes-fkc60b.com/cardapio';
  const recibo = cupomHtml({
    restaurante: { nome: 'Dois Corações Restaurante e Pizzaria', telefone: '', endereco: '', cnpj: '' },
    titulo: 'Pedido #1015', tipo: 'Retirada', quando: '14/12/2026, 20:29', cliente: null,
    itens: [{ quantidade: 1, descricao: '01 · À Moda, Broto + Cheddar', total: 3900, observacao: null }],
    observacao: null, pagamentos: [], totais: [{ rotulo: 'Total', valor: 3900 }],
    aReceber: { valor: 3900, combinado: 'Dinheiro na retirada, troco para 100,00', levarTroco: 6100 },
  }, url);
  const p = perfil('elgin');
  const bytes = htmlParaEscPos(recibo, 32, p.corte, p);
  const texto = new TextDecoder().decode(bytes);
  expect(bytes.every(b => b < 128)).toBe(true);
  for (const trecho of ['DOIS CORACOES', 'A Moda', 'NAO E DOCUMENTO FISCAL', 'R$ 39,00', 'R$ 61,00',
    'Peca pelo nosso cardapio digital', 'Obrigado pela preferencia!', url]) expect(texto).toContain(trecho);
  expect(texto).not.toContain('restaurantepizzaria2coracoes.com');
  expect(texto).not.toContain(String.fromCharCode(29, 33, 1, 29));
  expect(texto).not.toContain(corte);
});

it('separa escolha manual e fila automática, incluindo reimpressão no caixa', () => {
  expect(setorDoDocumento(mapa, true, false)).toBe('escolher');
  expect(setorDoDocumento({ ...mapa, manual: 'caixa' }, true, false)).toBe('caixa');
  expect(setorDoDocumento({ ...mapa, manual: 'caixa' }, true, true)).toBe('pizzaria');
  expect(setorDoDocumento(mapa, false, true)).toBe('caixa');
  expect(mapaValido({ ...mapa, manual: 'cozinha' })).toBe(false);
  expect(mapaValido({ ...mapa, destinos: { caixa: { ...celark, vias: 999 }, pizzaria: tomate } })).toBe(false);
});

it('mantém os destinos do agente anterior ao abrir a configuração', () => {
  const salvo = mapaWindows({ ...op, mapa: undefined }, '80');
  expect(salvo.destinos.cozinha?.fila).toBe('MTI');
  expect(salvo.manual).toBe('automatico');
  expect(salvo.destinos.caixa.bobina).toBe('80');
});

it('aplica largura, vias e corte do destino, sem alterar a comanda', async () => {
  const trabalhos: Array<{ fila: string; dados: string }> = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    trabalhos.push(JSON.parse(String(init.body)));
    return { status: 204 };
  });
  await enviarWindows(html, '80', op);
  await enviarWindows(html, '80', op, celark);
  expect(trabalhos.map(t => t.fila)).toEqual(['MTI','MTI','cupom']);
  expect(trabalhos.map(t => atob(t.dados).endsWith(corte))).toEqual([false,false,true]);
  expect(trabalhos.map(t => atob(t.dados).match(/-+/)?.[0].length)).toEqual([32,32,48]);
});

it('usa um único envio RawBT para as duas vias portáteis, sem guilhotina', async () => {
  const location = { href: '' };
  vi.stubGlobal('window', { location });
  await imprimirNoRawbt(html, 32, tomate);
  const dados = atob(location.href.split(',')[1]!.split('#')[0]!);
  expect(dados.match(/PEDIDO #12/g)).toHaveLength(2);
  expect(dados).not.toContain(corte);
});

it('oferece texto simples para diagnóstico de acentos e comandos', () => {
  const texto = new TextDecoder().decode(htmlParaEscPos(html, 32, false, { simples: true }));
  expect(texto).toContain('Acai com limao');
  expect(texto).toMatch(/^[ -~\n]+$/);
  expect(perfil('elgin').corte).toBe(false);
});
