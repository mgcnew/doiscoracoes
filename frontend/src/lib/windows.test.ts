import { afterEach, expect, it, vi } from 'vitest';
import { enviarWindows, filasWindows } from './windows';
import { comandaHtml } from '@/domain/impressao';

const op = { fila: 'caixa', cozinha: 'preparo', vias: 2, corte: false };
const pedido = { numero: 1, onde: 'Mesa 2', cliente: null, aviso: null, hora: '20h', itens: [], observacao: null };
afterEach(() => { vi.unstubAllGlobals(); });

it('envia duas comandas à cozinha e uma pré-conta ao caixa com corte', async () => {
  const destinos: Array<{fila: string; dados: string}> = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe('http://127.0.0.1:17841/imprimir');
    destinos.push(JSON.parse(String(init.body)));
    return { status: 204 };
  });
  await enviarWindows(comandaHtml('novo', pedido), '80', op);
  await enviarWindows(comandaHtml('pre_conta', pedido), '58', { ...op, vias: 1, corte: true });
  expect(destinos.map(d => d.fila)).toEqual(['preparo', 'preparo', 'caixa']);
  expect(destinos.map(d => atob(d.dados).endsWith(String.fromCharCode(29,86,66,0)))).toEqual([false,false,true]);
});

it('interrompe as vias quando o agente falha', async () => {
  const envio = vi.fn().mockResolvedValue({ status: 500 });
  vi.stubGlobal('fetch', envio);
  await expect(enviarWindows('Teste', '80', op)).rejects.toThrow();
  expect(envio).toHaveBeenCalledTimes(1);
});

it('recusa versões incompatíveis do agente', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ versao: 0, filas: ['cupom'] }));
  await expect(filasWindows()).rejects.toThrow('Versão incompatível');
});
