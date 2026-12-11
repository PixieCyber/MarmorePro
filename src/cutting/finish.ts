import type { CutoutKind, Edge, Piece } from './types';

export const LADOS: { id: Edge; label: string }[] = [
  { id: 'top', label: 'Topo' },
  { id: 'bottom', label: 'Base' },
  { id: 'left', label: 'Esq.' },
  { id: 'right', label: 'Dir.' }
];

export const TIPOS_RECORTE: { id: CutoutKind; label: string }[] = [
  { id: 'cuba', label: 'Cuba' },
  { id: 'cooktop', label: 'Cooktop' },
  { id: 'outro', label: 'Outro' }
];

/** Metros lineares de acabamento de UMA peça (topo/base = largura, esq./dir. = altura). */
export function edgeMeters(p: Piece): number {
  const mm = (p.edges ?? []).reduce((a, e) => a + (e === 'top' || e === 'bottom' ? p.width : p.height), 0);
  return mm / 1000;
}

/** Total de metros lineares de acabamento de todas as peças, já multiplicado pela quantidade. */
export function totalEdgeMeters(pieces: Piece[]): number {
  return pieces.filter((p) => p.qty > 0).reduce((a, p) => a + edgeMeters(p) * p.qty, 0);
}

/** Total de recortes por tipo (já multiplicado pela quantidade de peças). */
export function totalCutouts(pieces: Piece[]): Record<CutoutKind, number> {
  const t: Record<CutoutKind, number> = { cuba: 0, cooktop: 0, outro: 0 };
  for (const p of pieces) {
    if (p.qty <= 0) continue;
    for (const c of p.cutouts ?? []) t[c.kind] += c.qty * p.qty;
  }
  return t;
}

export function cutoutsText(p: Piece): string {
  return (p.cutouts ?? []).map((c) => `${c.qty}× ${TIPOS_RECORTE.find((t) => t.id === c.kind)?.label ?? c.kind}`).join(', ');
}

export function edgesText(p: Piece): string {
  return (p.edges ?? []).map((e) => LADOS.find((l) => l.id === e)?.label ?? e).join(', ');
}
