import { describe, expect, it } from 'vitest';
import { defaultPricePerM2, planCost } from '../src/cutting/cost';
import { labelRows } from '../src/cutting/labels';
import { nomeArquivo } from '../src/cutting/planPdf';
import { optimize } from '../src/cutting/optimizer';
import type { Piece } from '../src/cutting/types';

const peca = (id: string, w: number, h: number, qty = 1, extra: Partial<Piece> = {}): Piece => ({ id, label: id, width: w, height: h, qty, rotate: true, ...extra });
const base = { sheet: { width: 3000, height: 1800 }, kerf: 4, trim: 10 };

describe('custo do plano', () => {
  it('cobra só as chapas inteiras, não as sobras do estoque', () => {
    const r = optimize({
      ...base,
      extraSheets: [{ id: 'e1', label: 'Sobra', width: 1200, height: 800, qty: 1, grain: 'horizontal' }],
      pieces: [peca('a', 1000, 600), peca('b', 2900, 1700)]
    });
    expect(r.sheets.filter((s) => s.fromStock)).toHaveLength(1);
    const c = planCost(r, 400);
    expect(c.wholeSheets).toBe(1);
    expect(c.wholeAreaM2).toBeCloseTo(5.4);
    expect(c.total).toBe(2160);
    expect(c.perPieceM2).toBeGreaterThan(0);
  });

  it('sem preço o custo é zero', () => {
    const r = optimize({ ...base, pieces: [peca('a', 1000, 600)] });
    expect(planCost(r, 0).total).toBe(0);
  });

  it('sugere o preço do orçamento só quando é um preço único', () => {
    const item = (v: number) => ({ material_price_per_m2: v }) as never;
    expect(defaultPricePerM2({ items: [item(450), item(450)] })).toBe(450);
    expect(defaultPricePerM2({ items: [item(450), item(300)] })).toBe(0);
    expect(defaultPricePerM2({ items: [] })).toBe(0);
  });
});

describe('etiquetas', () => {
  it('uma por peça cortada, na numeração do desenho, com acabamento e recortes', () => {
    const pecas = [peca('a', 1000, 500, 2, { edges: ['top', 'left'], cutouts: [{ kind: 'cuba', qty: 1 }] }), peca('b', 800, 300)];
    const r = optimize({ ...base, pieces: pecas });
    const e = labelRows(r, pecas, 'Maria', 'ORC-1');
    expect(e).toHaveLength(3);
    expect(e.map((x) => x.n)).toEqual([1, 2, 3]);
    const comAcabamento = e.filter((x) => x.edges !== '');
    expect(comAcabamento).toHaveLength(2);
    expect(comAcabamento[0]).toMatchObject({ edges: 'Topo, Esq.', cutouts: '1× Cuba', customer: 'Maria', quote: 'ORC-1' });
    expect(e.find((x) => x.name.startsWith('a'))?.name).toMatch(/\(\d\/2\)/);
  });
});

describe('nome de arquivo', () => {
  it('troca acentos e símbolos por caracteres seguros', () => {
    expect(nomeArquivo('ORC 2026/001 – João')).toBe('ORC_2026_001_Joao');
  });
});
