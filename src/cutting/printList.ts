import type { Piece, PlanSheet } from './types';
import { cm } from './units';

export interface SummaryRow {
  label: string;
  size: string;
  qty: number;
  rotate: boolean;
}

export interface SheetRow {
  n: number;
  label: string;
  size: string;
  rotated: boolean;
}

/** Linhas da lista geral de peças (uma por tipo de peça, com a quantidade). */
export function summaryRows(pieces: Piece[]): SummaryRow[] {
  return pieces
    .filter((p) => p.width > 0 && p.height > 0 && p.qty > 0)
    .map((p) => ({ label: p.label || 'Peça', size: `${cm(p.width)} × ${cm(p.height)}`, qty: p.qty, rotate: p.rotate }));
}

/** Linhas de uma chapa: cada peça a cortar, numerada igual ao desenho, na orientação em que será cortada. */
export function sheetRows(sheet: PlanSheet): SheetRow[] {
  return sheet.placed.map((p, i) => ({
    n: i + 1,
    label: p.of > 1 ? `${p.label} (${p.n}/${p.of})` : p.label,
    size: `${cm(p.w)} × ${cm(p.h)}`,
    rotated: p.rotated
  }));
}

export const totalPieces = (pieces: Piece[]): number => summaryRows(pieces).reduce((n, r) => n + r.qty, 0);
