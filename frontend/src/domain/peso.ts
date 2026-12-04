/** Comida por peso (decisões do proprietário de 04/12/2026). */

/** "0,532" ou "0.532" → 532 gramas; vazio ou inválido → null. */
export function gramasDe(texto: string): number | null {
  const v = Number(texto.trim().replace(',', '.'));
  if (!Number.isFinite(v) || v <= 0 || v > 20) return null;
  return Math.round(v * 1000);
}

/** Valor do prato: peso × preço do quilo, ao centavo mais próximo (decisão de 04/12/2026). */
export const valorDoPeso = (precoKg: number, gramas: number) => Math.round((Math.round(precoKg * 100) * gramas) / 1000) / 100;

export const textoKg = (gramas: number) => `${(gramas / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kg`;
