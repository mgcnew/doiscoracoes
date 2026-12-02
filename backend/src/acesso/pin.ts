import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (senha: string, sal: Buffer, tamanho: number) => Promise<Buffer>;
const TAMANHO = 32;

/**
 * PIN de 4 números (D-11). Com só 10 mil combinações, a proteção real é o limite de
 * tentativas; o hash evita que o PIN fique legível no banco ou num backup.
 */
export const formatoPin = /^\d{4}$/;

/** Recusa PINs fáceis de adivinhar: todos iguais (1111) e sequências (1234, 4321). */
export function pinFraco(pin: string): boolean {
  const d = [...pin].map(Number);
  const passos = d.slice(1).map((n, i) => n - (d[i] ?? 0));
  return passos.every((p) => p === 0) || passos.every((p) => p === 1) || passos.every((p) => p === -1);
}

export function gerarPin(): string {
  for (;;) {
    const pin = String(randomInt(0, 10_000)).padStart(4, '0');
    if (!pinFraco(pin)) return pin;
  }
}

export async function hashPin(pin: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await scryptAsync(pin, sal, TAMANHO);
  return `scrypt$${sal.toString('base64')}$${hash.toString('base64')}`;
}

export async function conferirPin(pin: string, guardado: string): Promise<boolean> {
  const [alg, sal, hash] = guardado.split('$');
  if (alg !== 'scrypt' || !sal || !hash) return false;
  const esperado = Buffer.from(hash, 'base64');
  const calculado = await scryptAsync(pin, Buffer.from(sal, 'base64'), esperado.length);
  return timingSafeEqual(calculado, esperado);
}
