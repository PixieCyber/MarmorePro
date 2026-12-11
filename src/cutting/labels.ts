import { cutoutsText, edgesText } from './finish';
import type { OptimizeResult, Piece } from './types';
import { cm } from './units';

export interface LabelData {
  /** Número da peça no desenho da chapa (igual ao da folha de corte). */
  n: number;
  sheet: number;
  sheetCount: number;
  name: string;
  size: string;
  rotated: boolean;
  edges: string;
  cutouts: string;
  customer: string;
  quote: string;
}

/** Uma etiqueta por peça cortada, na mesma numeração do desenho. */
export function labelRows(result: OptimizeResult, pieces: Piece[], customer: string, quoteNumber: string): LabelData[] {
  const porId = new Map(pieces.map((p) => [p.id, p]));
  return result.sheets.flatMap((sh) =>
    sh.placed.map((p, i) => {
      const peca = porId.get(p.pid);
      return {
        n: i + 1,
        sheet: sh.index,
        sheetCount: result.sheetCount,
        name: p.of > 1 ? `${p.label} (${p.n}/${p.of})` : p.label,
        size: `${cm(p.w)} × ${cm(p.h)} cm`,
        rotated: p.rotated,
        edges: peca ? edgesText(peca) : '',
        cutouts: peca ? cutoutsText(peca) : '',
        customer,
        quote: quoteNumber
      };
    })
  );
}
