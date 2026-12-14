import { base64, htmlParaEscPos } from './rawbt';
import type { Bobina } from './aparelho';

const agente = 'http://127.0.0.1:17841';
export const siteOficial = typeof window !== 'undefined' &&
  window.location?.origin === 'https://xn--restaurantepizzaria2coraes-fkc60b.com';

export interface OpcoesWindows {
  fila: string;
  cozinha: string;
  vias: number;
  corte: boolean;
}

export async function filasWindows(): Promise<string[]> {
  const r = await fetch(agente + '/filas', { signal: AbortSignal.timeout(6000), cache: 'no-store' });
  if (!r.ok) throw new Error('Serviço indisponível');
  const info = await r.json();
  if (info.versao !== 1 || !Array.isArray(info.filas) || !info.filas.every((f: unknown) => typeof f === 'string'))
    throw new Error('Versão incompatível');
  return info.filas;
}

export async function enviarWindows(corpo: string, bobina: Bobina, op: OpcoesWindows) {
  const fila = corpo.startsWith('<section class="cozinha">') ? op.cozinha : op.fila;
  const dados = base64(htmlParaEscPos(corpo, bobina === '58' ? 32 : 48, op.corte));
  for (let i = 0; i < op.vias; i++) {
    const r = await fetch(agente + '/imprimir', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fila, dados }), signal: AbortSignal.timeout(15000),
    });
    if (r.status !== 204) throw new Error('Envio sem confirmação');
  }
}
