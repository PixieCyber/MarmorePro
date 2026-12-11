import { describe, expect, it } from 'vitest';
import { optimize } from '../src/cutting/optimizer';
import { allConflicts, applyManual, pieceKey, snapPosition, snapshotLayout } from '../src/cutting/manual';
import { edgeMeters, totalCutouts, totalEdgeMeters } from '../src/cutting/finish';
import type { Piece } from '../src/cutting/types';

const peca = (id: string, w: number, h: number, qty = 1, extra: Partial<Piece> = {}): Piece => ({ id, label: id, width: w, height: h, qty, rotate: true, ...extra });
const base = { sheet: { width: 3000, height: 1800 }, kerf: 4, trim: 10 };

describe('ajuste manual das peças', () => {
  it('a foto das posições reproduz exatamente o automático', () => {
    const auto = optimize({ ...base, pieces: [peca('a', 1000, 500, 2), peca('b', 800, 300)] });
    const igual = applyManual(auto, snapshotLayout(auto));
    expect(igual.sheets[0].placed).toEqual(auto.sheets[0].placed);
    expect(allConflicts(igual, 4, 10).size).toBe(0);
  });

  it('mover e girar atualiza a peça; sobrepor gera conflito', () => {
    const auto = optimize({ ...base, pieces: [peca('a', 1000, 500), peca('b', 800, 300)] });
    const layout = snapshotLayout(auto);
    const [ka, kb] = auto.sheets[0].placed.map(pieceKey);
    layout[ka] = { ...layout[ka], x: 100, y: 100, rotated: !layout[ka].rotated };
    const girada = applyManual(auto, layout);
    const a = girada.sheets[0].placed.find((p) => pieceKey(p) === ka)!;
    const original = auto.sheets[0].placed.find((p) => pieceKey(p) === ka)!;
    expect([a.w, a.h]).toEqual([original.h, original.w]);

    layout[kb] = { ...layout[kb], x: 120, y: 120 };
    expect(allConflicts(applyManual(auto, layout), 4, 10).size).toBe(2);
  });

  it('peça fora da área útil é conflito', () => {
    const auto = optimize({ ...base, pieces: [peca('a', 1000, 500)] });
    const layout = snapshotLayout(auto);
    const k = Object.keys(layout)[0];
    layout[k] = { ...layout[k], x: 2500, y: 10 };
    expect(allConflicts(applyManual(auto, layout), 4, 10).has(k)).toBe(true);
  });

  it('gruda na borda e na peça vizinha respeitando o disco', () => {
    const auto = optimize({ ...base, pieces: [peca('a', 1000, 500), peca('b', 800, 300)] });
    const sheet = auto.sheets[0];
    const [a, b] = sheet.placed;
    const alvo = snapPosition(sheet, b, a.x + a.w + 4 + 7, a.y + 3, 4, 10, 20);
    expect(alvo).toEqual({ x: a.x + a.w + 4, y: a.y });
  });
});

describe('acabamento e recortes', () => {
  it('soma metros lineares por lado e multiplica pela quantidade', () => {
    const p = peca('bancada', 2500, 600, 2, { edges: ['top', 'left'] });
    expect(edgeMeters(p)).toBeCloseTo(3.1);
    expect(totalEdgeMeters([p, peca('x', 1000, 500)])).toBeCloseTo(6.2);
  });

  it('conta recortes por tipo', () => {
    const t = totalCutouts([peca('a', 1000, 500, 2, { cutouts: [{ kind: 'cuba', qty: 1 }, { kind: 'cooktop', qty: 1 }] }), peca('b', 500, 500, 1, { cutouts: [{ kind: 'cuba', qty: 2 }] })]);
    expect(t).toEqual({ cuba: 4, cooktop: 2, outro: 0 });
  });
});
