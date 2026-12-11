// Otimizador de plano de corte 2D (corte guilhotina) para chapas de pedra.
// Todas as medidas internas em milímetros (inteiros).
import type { AlgorithmId, Grain, Item, OptimizeInput, OptimizeResult, Piece, Rect } from './types';

type Score = number[];
type FitFn = (r: Rect, pw: number, ph: number) => Score;
type SplitFn = (rw: number, rh: number) => boolean;

const SORTS: Record<string, (a: Item, b: Item) => number> = {
  area: (a, b) => b.w * b.h - a.w * a.h,
  maiorLado: (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h,
  largura: (a, b) => b.w - a.w || b.h - a.h,
  altura: (a, b) => b.h - a.h || b.w - a.w,
  perimetro: (a, b) => b.w + b.h - (a.w + a.h)
};

// Menor pontuação = melhor encaixe.
const FITS: Record<string, FitFn> = {
  area: (r, pw, ph) => [r.w * r.h - pw * ph, Math.min(r.w - pw, r.h - ph)],
  ladoCurto: (r, pw, ph) => [Math.min(r.w - pw, r.h - ph), Math.max(r.w - pw, r.h - ph)],
  ladoLongo: (r, pw, ph) => [Math.max(r.w - pw, r.h - ph), Math.min(r.w - pw, r.h - ph)]
};

// true => corte horizontal primeiro (o retângulo de cima ocupa toda a largura).
const SPLITS: Record<string, SplitFn> = {
  eixoCurto: (rw, rh) => rw <= rh,
  eixoLongo: (rw, rh) => rw > rh,
  horizontal: () => true,
  vertical: () => false
};

function cmp(a: Score, b: Score): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

function expandItems(pieces: Piece[]): Item[] {
  const items: Item[] = [];
  for (const p of pieces) {
    for (let i = 1; i <= p.qty; i++) {
      items.push({ pid: p.id, label: p.label, w: p.width, h: p.height, rotate: !!p.rotate, n: i, of: p.qty });
    }
  }
  return items;
}

interface WorkSheet {
  free: Rect[];
  placed: { pid: string; label: string; n: number; of: number; x: number; y: number; w: number; h: number; rotated: boolean }[];
  width: number;
  height: number;
  label: string;
  grain: Grain;
  fromStock: boolean;
  sourceId?: string;
}

interface SheetKind {
  id: string;
  label: string;
  width: number;
  height: number;
  grain: Grain;
  fromStock: boolean;
}

interface Candidate {
  si: number;
  fi: number;
  rot: boolean;
  pw: number;
  ph: number;
  score: Score;
}

/** Orientações permitidas para a peça nesta chapa. Peça que não pode girar segue o veio da chapa. */
function orientations(item: Item, grain: Grain): boolean[] {
  if (!item.rotate) return [grain === 'vertical'];
  return item.w !== item.h ? [false, true] : [false];
}

function fitsSheet(item: Item, usableW: number, usableH: number, grain: Grain): boolean {
  return orientations(item, grain).some((rot) => (rot ? item.h : item.w) <= usableW && (rot ? item.w : item.h) <= usableH);
}

function pack(items: Item[], full: SheetKind, stock: (SheetKind & { left: number })[], trim: number, kerf: number, fitFn: FitFn, splitFn: SplitFn): WorkSheet[] | null {
  const sheets: WorkSheet[] = [];
  const remaining = stock.map((k) => ({ ...k }));

  const openFor = (item: Item): boolean => {
    // 1) a menor sobra/chapa de estoque em que a peça cabe; 2) senão, chapa inteira.
    const candidates = remaining
      .filter((k) => k.left > 0 && fitsSheet(item, k.width - 2 * trim, k.height - 2 * trim, k.grain))
      .sort((a, b) => a.width * a.height - b.width * b.height);
    const kind: SheetKind | undefined = candidates[0] ?? (fitsSheet(item, full.width - 2 * trim, full.height - 2 * trim, full.grain) ? full : undefined);
    if (!kind) return false;
    if (candidates[0]) candidates[0].left -= 1;
    const uw = kind.width - 2 * trim;
    const uh = kind.height - 2 * trim;
    sheets.push({ free: [{ x: 0, y: 0, w: uw + kerf, h: uh + kerf }], placed: [], width: kind.width, height: kind.height, label: kind.label, grain: kind.grain, fromStock: kind.fromStock, sourceId: kind.fromStock ? kind.id : undefined });
    return true;
  };

  const findBest = (list: WorkSheet[], item: Item, offset = 0): Candidate | null => {
    let best: Candidate | null = null;
    list.forEach((sheet, idx) => {
      sheet.free.forEach((r, fi) => {
        for (const rot of orientations(item, sheet.grain)) {
          const pw = (rot ? item.h : item.w) + kerf;
          const ph = (rot ? item.w : item.h) + kerf;
          if (pw > r.w || ph > r.h) continue;
          const score = fitFn(r, pw, ph);
          if (!best || cmp(score, best.score) < 0) best = { si: idx + offset, fi, rot, pw, ph, score };
        }
      });
    });
    return best;
  };

  for (const item of items) {
    let best = findBest(sheets, item);
    if (!best) {
      if (!openFor(item)) return null; // não cabe em nenhuma chapa disponível
      best = findBest([sheets[sheets.length - 1]], item, sheets.length - 1);
      if (!best) return null;
    }
    const sheet = sheets[best.si];
    const r = sheet.free[best.fi];
    sheet.placed.push({
      pid: item.pid,
      label: item.label,
      n: item.n,
      of: item.of,
      x: r.x,
      y: r.y,
      w: best.rot ? item.h : item.w,
      h: best.rot ? item.w : item.h,
      rotated: best.rot
    });
    const rw = r.w - best.pw;
    const rh = r.h - best.ph;
    const next: Rect[] = [];
    if (splitFn(rw, rh)) {
      if (rw > 0) next.push({ x: r.x + best.pw, y: r.y, w: rw, h: best.ph });
      if (rh > 0) next.push({ x: r.x, y: r.y + best.ph, w: r.w, h: rh });
    } else {
      if (rw > 0) next.push({ x: r.x + best.pw, y: r.y, w: rw, h: r.h });
      if (rh > 0) next.push({ x: r.x, y: r.y + best.ph, w: best.pw, h: rh });
    }
    sheet.free.splice(best.fi, 1, ...next);
  }
  return sheets;
}

export const ALGORITMOS: Record<AlgorithmId, { label: string; fits: string[] }> = {
  auto: { label: 'Automático (melhor de todos)', fits: ['area', 'ladoCurto', 'ladoLongo'] },
  area: { label: 'Melhor área', fits: ['area'] },
  ladoCurto: { label: 'Lado curto', fits: ['ladoCurto'] },
  ladoLongo: { label: 'Lado longo', fits: ['ladoLongo'] }
};

function largestOffcut(sheet: WorkSheet, kerf: number): number {
  let m = 0;
  for (const r of sheet.free) {
    const w = r.w - kerf;
    const h = r.h - kerf;
    if (w > 0 && h > 0) m = Math.max(m, w * h);
  }
  return m;
}

export function optimize({ sheet, grain = 'horizontal', extraSheets = [], pieces, kerf = 0, trim = 0, algorithm = 'auto' }: OptimizeInput): OptimizeResult {
  const usableW = sheet.width - 2 * trim;
  const usableH = sheet.height - 2 * trim;
  const algo: AlgorithmId = ALGORITMOS[algorithm] ? algorithm : 'auto';
  const result: OptimizeResult = { algorithm: algo, sheets: [], unplaced: [], pieceArea: 0, sheetArea: 0, sheetCount: 0, utilization: 0 };
  if (usableW <= 0 || usableH <= 0) {
    result.error = 'A margem de refilo é maior que a chapa.';
    return result;
  }

  const full: SheetKind = { id: 'full', label: 'Chapa inteira', width: sheet.width, height: sheet.height, grain, fromStock: false };
  const stock = extraSheets
    .filter((e) => e.qty > 0 && e.width - 2 * trim > 0 && e.height - 2 * trim > 0)
    .map((e) => ({ id: e.id, label: e.label || 'Sobra', width: e.width, height: e.height, grain: e.grain, fromStock: true, left: e.qty }));

  const items: Item[] = [];
  for (const it of expandItems(pieces.filter((p) => p.width > 0 && p.height > 0 && p.qty > 0))) {
    const fits = fitsSheet(it, usableW, usableH, grain) || stock.some((k) => fitsSheet(it, k.width - 2 * trim, k.height - 2 * trim, k.grain));
    if (fits) items.push(it);
    else result.unplaced.push(it);
  }
  if (!items.length) return result;

  let best: { sheets: WorkSheet[]; score: Score } | null = null;
  for (const sortFn of Object.values(SORTS)) {
    const ordered = [...items].sort(sortFn);
    for (const fitName of ALGORITMOS[algo].fits) {
      for (const splitFn of Object.values(SPLITS)) {
        const sheets = pack(ordered, full, stock, trim, kerf, FITS[fitName], splitFn);
        if (!sheets) continue;
        const fullOpened = sheets.filter((s) => !s.fromStock).length;
        const area = sheets.reduce((a, s) => a + s.width * s.height, 0);
        const score = [fullOpened, area, -largestOffcut(sheets[sheets.length - 1], kerf)];
        if (!best || cmp(score, best.score) < 0) best = { sheets, score };
      }
    }
  }
  if (!best) {
    result.unplaced.push(...items);
    return result;
  }

  result.sheets = best.sheets.map((s, i) => {
    const placed = s.placed.map((p) => ({ ...p, x: p.x + trim, y: p.y + trim }));
    const used = placed.reduce((a, p) => a + p.w * p.h, 0);
    const offcuts = s.free
      .map((r) => ({ x: r.x + trim, y: r.y + trim, w: r.w - kerf, h: r.h - kerf }))
      .filter((r) => r.w >= 50 && r.h >= 50);
    return {
      index: i + 1,
      width: s.width,
      height: s.height,
      label: s.label,
      grain: s.grain,
      fromStock: s.fromStock,
      sourceId: s.sourceId,
      placed,
      offcuts,
      usedArea: used,
      utilization: used / (s.width * s.height)
    };
  });
  result.sheetCount = result.sheets.length;
  result.pieceArea = result.sheets.reduce((a, s) => a + s.usedArea, 0);
  result.sheetArea = result.sheets.reduce((a, s) => a + s.width * s.height, 0);
  result.utilization = result.pieceArea / result.sheetArea;
  return result;
}
