/** Comida por peso (decisões do proprietário de 04/12/2026). */

/** Valor do prato: peso × preço do quilo, ao centavo mais próximo (decisão de 04/12/2026). */
export const valorDoPeso = (precoKg: number, gramas: number) => Math.round((Math.round(precoKg * 100) * gramas) / 1000) / 100;

export const textoKg = (gramas: number) => `${(gramas / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kg`;

/**
 * Campo do peso com a vírgula automática: só os números contam, e os três últimos são os gramas.
 * "532" → 532 g ("0,532"); "1250" → 1.250 g ("1,250"). Até 20 kg.
 */
export function gramasDigitadas(texto: string): number {
  const digitos = texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, 5);
  return Math.min(Number(digitos || '0'), 20_000);
}

export const pesoNoCampo = (gramas: number) => (gramas ? (gramas / 1000).toFixed(3).replace('.', ',') : '');
