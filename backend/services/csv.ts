/**
 * CSV compatível com o Excel em português: separador ";", vírgula decimal, UTF-8 com BOM.
 * Textos que começam com = + - @ (ou tab/CR) recebem um apóstrofo na frente para impedir
 * "injeção de fórmula" quando a planilha é aberta (CSV injection).
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export type Cell = string | number | null | undefined;

export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v).replace('.', ',') : '';
  let t = v.replace(/\r?\n/g, ' ');
  if (FORMULA_START.test(t)) t = `'${t}`;
  return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  const lines = [header, ...rows].map((r) => r.map(csvCell).join(';'));
  return `﻿${lines.join('\r\n')}\r\n`;
}

/** AAAA-MM-DD → DD/MM/AAAA (vazio se inválida). */
export const brDate = (iso?: string | null): string => {
  const m = iso && /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};
