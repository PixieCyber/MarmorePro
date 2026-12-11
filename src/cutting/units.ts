/** Converte centímetros (o que se digita) em milímetros inteiros (o que o algoritmo usa). */
export const mm = (cm: number | string): number => Math.round((Number(cm) || 0) * 10);

/** Milímetros como centímetros: 2400 vira "240". */
export const cm = (v: number): string => (v / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** Milímetros quadrados como metros quadrados. */
export const m2 = (v: number): string => (v / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Fração como porcentagem: 0.949 vira "94,9%". */
export const pct = (v: number): string => (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';

/** Código curto e aleatório para identificar cada peça. */
export const uid = (): string => Math.random().toString(36).slice(2, 9);
