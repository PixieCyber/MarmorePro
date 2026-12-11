import type { OptimizeResult, Placed, PlanSheet } from './types';

/** Posição escolhida à mão para uma peça. `sheet` é o número da chapa (1, 2, ...). Medidas em mm. */
export interface ManualMove {
  sheet: number;
  x: number;
  y: number;
  rotated: boolean;
}
export type ManualLayout = Record<string, ManualMove>;

export const pieceKey = (p: Pick<Placed, 'pid' | 'n'>): string => `${p.pid}#${p.n}`;

/** Foto das posições atuais: ponto de partida da edição manual. */
export function snapshotLayout(result: OptimizeResult): ManualLayout {
  const layout: ManualLayout = {};
  for (const s of result.sheets) {
    for (const p of s.placed) layout[pieceKey(p)] = { sheet: s.index, x: p.x, y: p.y, rotated: p.rotated };
  }
  return layout;
}

function usedArea(placed: Placed[]): number {
  return placed.reduce((a, p) => a + p.w * p.h, 0);
}

/**
 * Aplica as posições manuais sobre o resultado automático.
 * As chapas (tamanhos) vêm do automático; as peças vão para onde o usuário as colocou.
 * Peças que sumiram do cálculo são ignoradas; peças novas ficam onde o automático as pôs.
 */
export function applyManual(result: OptimizeResult, layout: ManualLayout): OptimizeResult {
  const sheets: PlanSheet[] = result.sheets.map((s) => ({ ...s, placed: [], offcuts: [] }));
  for (const s of result.sheets) {
    for (const p of s.placed) {
      const m = layout[pieceKey(p)];
      const target = m ? sheets[m.sheet - 1] : undefined;
      if (!m || !target) {
        sheets[s.index - 1].placed.push(p);
        continue;
      }
      const swap = m.rotated !== p.rotated;
      target.placed.push({ ...p, x: m.x, y: m.y, w: swap ? p.h : p.w, h: swap ? p.w : p.h, rotated: m.rotated });
    }
  }
  for (const s of sheets) {
    s.usedArea = usedArea(s.placed);
    s.utilization = s.usedArea / (s.width * s.height);
  }
  const pieceArea = sheets.reduce((a, s) => a + s.usedArea, 0);
  const sheetArea = sheets.reduce((a, s) => a + s.width * s.height, 0);
  return { ...result, sheets, pieceArea, sheetArea, utilization: sheetArea ? pieceArea / sheetArea : 0 };
}

/** Chaves das peças fora da área útil da chapa ou encostadas em outra (considerando o disco). */
export function conflictKeys(sheet: PlanSheet, kerf: number, trim: number): Set<string> {
  const bad = new Set<string>();
  const list = sheet.placed;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a.x < trim || a.y < trim || a.x + a.w > sheet.width - trim || a.y + a.h > sheet.height - trim) bad.add(pieceKey(a));
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (a.x < b.x + b.w + kerf && b.x < a.x + a.w + kerf && a.y < b.y + b.h + kerf && b.y < a.y + a.h + kerf) {
        bad.add(pieceKey(a));
        bad.add(pieceKey(b));
      }
    }
  }
  return bad;
}

export function allConflicts(result: OptimizeResult, kerf: number, trim: number): Set<string> {
  const all = new Set<string>();
  for (const s of result.sheets) for (const k of conflictKeys(s, kerf, trim)) all.add(k);
  return all;
}

/** Gruda a peça (x, y) nas bordas da chapa e das outras peças quando estiver a menos de `limite` mm. */
export function snapPosition(sheet: PlanSheet, moving: Placed, x: number, y: number, kerf: number, trim: number, limite: number): { x: number; y: number } {
  const xs = [trim, sheet.width - trim - moving.w];
  const ys = [trim, sheet.height - trim - moving.h];
  for (const o of sheet.placed) {
    if (pieceKey(o) === pieceKey(moving)) continue;
    xs.push(o.x + o.w + kerf, o.x - moving.w - kerf, o.x);
    ys.push(o.y + o.h + kerf, o.y - moving.h - kerf, o.y);
  }
  const perto = (v: number, cands: number[]) => {
    let best = v;
    let dist = limite;
    for (const c of cands) {
      const d = Math.abs(c - v);
      if (d <= dist) {
        dist = d;
        best = c;
      }
    }
    return Math.round(best);
  };
  return { x: perto(x, xs), y: perto(y, ys) };
}
