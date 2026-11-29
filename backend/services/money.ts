/**
 * Aritmética decimal segura para valores monetários e áreas.
 *
 * Em vez de acumular somas em ponto flutuante, os cálculos trabalham com inteiros
 * (centavos, 1e-4 m², partes-por-milhão) e só convertem para `number` na borda.
 * Arredondamento: "meio para cima" (half-up), padrão comercial brasileiro.
 */

/** Converte `value` para inteiro na escala 10^decimals, arredondando half-up (sem ruído de float). */
export function toScaled(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const abs = Math.abs(value);
  // toFixed(10) elimina o ruído binário (ex.: 1.005 → "1.0050000000") antes de escalar.
  const scaled = Math.round(Number(`${abs.toFixed(10)}e${decimals}`));
  return value < 0 ? -scaled : scaled;
}

export const toCents = (value: number): number => toScaled(value, 2);
export const fromCents = (cents: number): number => cents / 100;

/** (a × b) / d com arredondamento half-up para inteiros não negativos. */
export function mulDivRound(a: number, b: number, d: number): number {
  if (d === 0) return 0;
  const sign = Math.sign(a) * Math.sign(b) * Math.sign(d);
  const num = Math.abs(a) * Math.abs(b);
  const den = Math.abs(d);
  const q = Math.floor(num / den);
  const r = num - q * den;
  const rounded = r * 2 >= den ? q + 1 : q;
  return sign < 0 ? -rounded : rounded;
}

/** Arredonda um número para `decimals` casas (half-up). */
export function roundTo(value: number, decimals: number): number {
  return toScaled(value, decimals) / 10 ** decimals;
}
