import { base64, htmlParaEscPos } from './rawbt';
import type { Bobina } from './aparelho';
import { mapaValido, type Destino, type MapaImpressao } from './perfisImpressao';

const agente = 'http://127.0.0.1:17841';
export const siteOficial = typeof window !== 'undefined' &&
  window.location?.origin === 'https://xn--restaurantepizzaria2coraes-fkc60b.com';

export interface OpcoesWindows {
  mapa?: MapaImpressao;
  fila: string;
  cozinha: string;
  vias: number;
  corte: boolean;
}

export async function consultarAgente(): Promise<{ versao: number; filas: string[] }> {
  const r = await fetch(agente + '/filas', { signal: AbortSignal.timeout(6000), cache: 'no-store' });
  if (!r.ok) throw new Error('Serviço indisponível');
  const info = await r.json();
  if (![1, 2].includes(info.versao) || !Array.isArray(info.filas) || !info.filas.every((f: unknown) => typeof f === 'string'))
    throw new Error('Versão incompatível');
  return info;
}

export async function filasWindows(): Promise<string[]> {
  return (await consultarAgente()).filas;
}

export function mapaWindows(op: OpcoesWindows, bobina: Bobina): MapaImpressao {
  if (mapaValido(op.mapa)) return op.mapa;
  const caixa: Destino = { modelo: bobina === '80' ? 'celark' : 'outro', bobina, fila: op.fila, vias: op.vias,
    corte: op.corte, simples: false, compacto: false, espacado: false };
  const cozinha = op.cozinha !== op.fila ? { ...caixa, fila: op.cozinha } : undefined;
  return { destinos: { caixa, cozinha }, comandas: cozinha ? 'cozinha' : 'caixa', manual: 'automatico' };
}

export async function enviarWindows(corpo: string, bobina: Bobina, op: OpcoesWindows, destino?: Destino) {
  const mapa = mapaWindows(op, bobina);
  const d = destino ?? mapa.destinos[corpo.startsWith('<section class="cozinha">') ? mapa.comandas : 'caixa'];
  if (!d) throw new Error('Destino não configurado');
  const fila = d.fila;
  const bytes = htmlParaEscPos(corpo, d.bobina === '58' ? 32 : 48, d.corte, d);
  const dados = base64(d.simples ? Uint8Array.from([27, 64, ...bytes]) : bytes);
  for (let i = 0; i < d.vias; i++) {
    const r = await fetch(agente + '/imprimir', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fila, dados }), signal: AbortSignal.timeout(15000),
    });
    if (r.status !== 204) throw new Error('Envio sem confirmação');
  }
}
