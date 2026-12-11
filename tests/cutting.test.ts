import { describe, expect, it } from 'vitest';
import { optimize } from '../src/cutting/optimizer';
import { piecesFromQuote } from '../src/cutting/pieces';
import { sheetRows, summaryRows, totalPieces } from '../src/cutting/printList';
import { mm } from '../src/cutting/units';
import type { Piece } from '../src/cutting/types';

const peca = (id: string, w: number, h: number, qty = 1, rotate = true): Piece => ({ id, label: id, width: w, height: h, qty, rotate });

describe('optimize', () => {
  it('cabe uma peça em uma chapa', () => {
    const r = optimize({ sheet: { width: 3000, height: 1800 }, pieces: [peca('a', 1000, 500)] });
    expect(r.sheetCount).toBe(1);
    expect(r.unplaced).toHaveLength(0);
  });

  it('separa peça maior que a chapa em "unplaced"', () => {
    const r = optimize({ sheet: { width: 1000, height: 1000 }, pieces: [peca('grande', 2000, 2000)] });
    expect(r.unplaced).toHaveLength(1);
    expect(r.sheetCount).toBe(0);
  });

  it('nenhuma peça passa da chapa nem se sobrepõe', () => {
    const r = optimize({ sheet: { width: 3000, height: 1800 }, pieces: [peca('a', 900, 600, 6), peca('b', 1200, 400, 4)], kerf: 4, trim: 10 });
    for (const s of r.sheets) {
      for (const p of s.placed) {
        expect(p.x + p.w).toBeLessThanOrEqual(3000 - 10);
        expect(p.y + p.h).toBeLessThanOrEqual(1800 - 10);
      }
      for (let i = 0; i < s.placed.length; i++) {
        for (let j = i + 1; j < s.placed.length; j++) {
          const a = s.placed[i];
          const b = s.placed[j];
          const sobrepoe = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
          expect(sobrepoe).toBe(false);
        }
      }
    }
    expect(r.sheets.reduce((n, s) => n + s.placed.length, 0)).toBe(10);
  });

  it('avisa quando o refilo é maior que a chapa', () => {
    const r = optimize({ sheet: { width: 100, height: 100 }, pieces: [peca('a', 10, 10)], trim: 60 });
    expect(r.error).toBeTruthy();
  });
});

describe('piecesFromQuote', () => {
  it('converte cm do orçamento em mm e ignora itens sem medida', () => {
    const quote = {
      items: [
        { description: 'Bancada', quantity: 2, length_cm: 250, width_cm: 60 },
        { description: 'Sem medida', quantity: 1, length_cm: 0, width_cm: 60 }
      ]
    } as unknown as Parameters<typeof piecesFromQuote>[0];
    const pecas = piecesFromQuote(quote);
    expect(pecas).toHaveLength(1);
    expect(pecas[0]).toMatchObject({ label: 'Bancada', width: 2500, height: 600, qty: 2 });
  });
});

describe('mm', () => {
  it('converte cm em mm inteiros', () => {
    expect(mm(12.5)).toBe(125);
    expect(mm('abc')).toBe(0);
  });
});

describe('lista de impressão', () => {
  it('resume as peças e numera as peças de cada chapa', () => {
    const pecas = [peca('a', 1000, 500, 2), peca('b', 800, 300)];
    expect(summaryRows(pecas)).toEqual([
      { label: 'a', size: '100 × 50', qty: 2, rotate: true },
      { label: 'b', size: '80 × 30', qty: 1, rotate: true }
    ]);
    expect(totalPieces(pecas)).toBe(3);
    const r = optimize({ sheet: { width: 3000, height: 1800 }, pieces: pecas });
    const linhas = sheetRows(r.sheets[0]);
    expect(linhas).toHaveLength(3);
    expect(linhas.map((l) => l.n)).toEqual([1, 2, 3]);
    expect(linhas.some((l) => l.label === 'a (1/2)')).toBe(true);
  });
});

describe('chapas de tamanhos diferentes e veio', () => {
  const chapa = { width: 3000, height: 1800 };

  it('usa a sobra antes de abrir chapa inteira', () => {
    const sobra = { id: 's1', label: 'Sobra', width: 1200, height: 800, qty: 1, grain: 'horizontal' as const };
    const r = optimize({ sheet: chapa, extraSheets: [sobra], pieces: [peca('a', 1000, 600)] });
    expect(r.sheetCount).toBe(1);
    expect(r.sheets[0]).toMatchObject({ fromStock: true, width: 1200, height: 800 });
  });

  it('abre chapa inteira para o que não cabe na sobra, e respeita a quantidade da sobra', () => {
    const sobra = { id: 's1', label: 'Sobra', width: 1200, height: 800, qty: 1, grain: 'horizontal' as const };
    const r = optimize({ sheet: chapa, extraSheets: [sobra], pieces: [peca('a', 1000, 600, 2)] });
    expect(r.sheets.filter((s) => s.fromStock)).toHaveLength(1);
    expect(r.sheets.filter((s) => !s.fromStock)).toHaveLength(1);
    expect(r.sheets.reduce((n, s) => n + s.placed.length, 0)).toBe(2);
  });

  it('usa chapa de estoque maior que a chapa inteira quando a peça só cabe nela', () => {
    const grande = { id: 'g', label: 'Chapa grande', width: 3200, height: 2000, qty: 1, grain: 'horizontal' as const };
    const r = optimize({ sheet: { width: 1000, height: 1000 }, extraSheets: [grande], pieces: [peca('a', 3100, 1900)] });
    expect(r.unplaced).toHaveLength(0);
    expect(r.sheets[0]).toMatchObject({ fromStock: true, width: 3200 });
  });

  it('peça que não gira segue o veio da chapa', () => {
    const horizontal = optimize({ sheet: { width: 2400, height: 800 }, pieces: [peca('a', 2000, 500, 1, false)] });
    expect(horizontal.sheets[0].placed[0]).toMatchObject({ w: 2000, h: 500, rotated: false });

    const vertical = optimize({ sheet: { width: 800, height: 2400 }, grain: 'vertical', pieces: [peca('a', 2000, 500, 1, false)] });
    expect(vertical.sheets[0].placed[0]).toMatchObject({ w: 500, h: 2000, rotated: true });

    const semCaber = optimize({ sheet: { width: 800, height: 2400 }, grain: 'horizontal', pieces: [peca('a', 2000, 500, 1, false)] });
    expect(semCaber.unplaced).toHaveLength(1);
  });
});
