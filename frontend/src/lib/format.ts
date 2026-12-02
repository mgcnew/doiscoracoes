const brlFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const intFormat = new Intl.NumberFormat('pt-BR');

/** R$ 1.234,56 */
export function brl(value: number): string {
  return 'R$ ' + brlFormat.format(value);
}

/** R$ 1.235 (sem centavos) */
export function brl0(value: number): string {
  return 'R$ ' + intFormat.format(Math.round(value));
}

/** 1,2 mil ou 864 */
export function brlK(value: number): string {
  if (value >= 1000) {
    return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value / 1000) + ' mil';
  }
  return String(Math.round(value));
}

export function int(value: number): string {
  return intFormat.format(value);
}

/** Interpreta "1.067,50" ou "1067.50" como número. Retorna null quando inválido. */
export function parseBRL(text: string): number | null {
  const clean = text.replace(/[R$\s]/g, '');
  if (clean === '') return null;
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/** Formata número como texto de campo: 1067.5 → "1.067,50" */
export function brlInput(value: number): string {
  return brlFormat.format(value);
}

/** Centavos inteiros (como o backend guarda) em reais formatados. */
export function brlCentavos(centavos: number): string {
  return brl(centavos / 100);
}
