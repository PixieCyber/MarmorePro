import { describe, expect, it } from 'vitest';
import {
  applyProfit, calculateFinishesCost, calculateFreight, calculateFullQuote, calculateMaterialCost,
  calculatePieceAreaM2, calculateServicesCost, calculateTotalAreaM2, roundCurrency
} from '../backend/services/quoteCalculator.js';
import { toCents, toScaled, mulDivRound } from '../backend/services/money.js';

const piece = (over: Record<string, unknown> = {}) => ({
  description: 'Peça', quantity: 1, length_cm: 100, width_cm: 50, material_price_per_m2: 200, ...over
}) as never;

describe('aritmética decimal', () => {
  it('arredonda half-up sem ruído de ponto flutuante', () => {
    expect(roundCurrency(1.005)).toBe(1.01);
    expect(roundCurrency(2.675)).toBe(2.68);
    expect(roundCurrency(0.1 + 0.2)).toBe(0.3);
    expect(toCents(19.99)).toBe(1999);
    expect(toScaled(1.0049999999, 2)).toBe(100);
    expect(mulDivRound(1, 1, 2)).toBe(1); // 0,5 → 1
    expect(mulDivRound(1, 1, 3)).toBe(0);
  });
});

describe('regras originais (exemplos do sistema)', () => {
  it('área: 92 x 5 cm = 0,046 m²; 2 peças = 0,092 m²', () => {
    expect(calculatePieceAreaM2(92, 5)).toBe(0.046);
    expect(calculateTotalAreaM2(92, 5, 2)).toBe(0.092);
  });
  it('material: 0,092 m² x R$180 = R$16,56', () => expect(calculateMaterialCost(0.092, 180)).toBe(16.56));
  it('margem 30%: custo 100 → 142,86 (lucro 42,86)', () => {
    expect(applyProfit(100, 'MARGIN', 30)).toEqual({ salePrice: 142.86, profitAmount: 42.86 });
  });
  it('markup 1,4: custo 100 → 140,00', () => {
    expect(applyProfit(100, 'MARKUP', 30, 1.4)).toEqual({ salePrice: 140, profitAmount: 40 });
  });
  it('limites: margem máx 99,99% e markup mínimo 1; custo zero → preço zero', () => {
    expect(applyProfit(100, 'MARGIN', 150).salePrice).toBe(1_000_000);
    expect(applyProfit(100, 'MARKUP', 0, 0.5).salePrice).toBe(100);
    expect(applyProfit(0, 'MARGIN', 35)).toEqual({ salePrice: 0, profitAmount: 0 });
  });
  it('frete: por km e fixo', () => {
    expect(calculateFreight('POR_KM', 0, 25, 3)).toBe(75);
    expect(calculateFreight('FIXO', 100)).toBe(100);
    expect(calculateFreight('MANUAL', 80, 999, 9)).toBe(80);
  });
  it('orçamento completo: bancada 200x60 com margem 35% e frete global', () => {
    const q = calculateFullQuote({
      pricing_method: 'MARGIN', profit_margin: 35, freight_mode: 'FIXO', freight_cost: 50, freight_distribution: 'GLOBAL',
      items: [piece({
        length_cm: 200, width_cm: 60, material_price_per_m2: 290,
        finishes: [{ finish_id: 'f', name: 'Meia Esquadria', pricing_type: 'POR_METRO', price: 45, quantity: 2.6, unit: 'm', total: 0 }],
        services: [{ service_id: 's', name: 'Recorte Cuba', pricing_type: 'POR_UNIDADE', price: 80, quantity: 1, unit: 'un', total: 0 }]
      })]
    });
    expect(q.items[0].area_m2).toBe(1.2);
    expect(q.material_cost).toBe(348);
    expect(q.finishing_cost).toBe(117);
    expect(q.service_cost).toBe(80);
    expect(q.total_cost).toBe(595);
    expect(q.final_total).toBe(915.38);
  });
});

describe('cobrança de acabamentos e serviços', () => {
  const fin = (pricing_type: string, price: number, quantity: number) => ({ finish_id: 'x', name: 'x', pricing_type, price, quantity, unit: '', total: 0 }) as never;
  it('POR_M2 usa a área total; POR_METRO sem metragem usa comprimento x peças', () => {
    expect(calculateFinishesCost([fin('POR_M2', 100, 1)], 100, 2, 1)).toBe(200);
    expect(calculateFinishesCost([fin('POR_METRO', 10, 0)], 150, 0, 2)).toBe(30); // 1,5 m x 2 peças x R$10
    expect(calculateFinishesCost([fin('POR_METRO', 10, 2.5)], 150, 0, 2)).toBe(25);
    expect(calculateServicesCost([fin('FIXO', 90, 1), fin('POR_UNIDADE', 25, 3)] as never)).toBe(165);
  });
  it('não altera os objetos recebidos (função pura)', () => {
    const list = [fin('FIXO', 10, 1)] as { total: number }[];
    calculateFinishesCost(list as never);
    expect(list[0].total).toBe(0);
  });
});

describe('frete distribuído por peça (correção)', () => {
  it('o frete por peça entra no custo total e a soma das peças é exatamente o frete', () => {
    const q = calculateFullQuote({
      pricing_method: 'MARKUP', markup_factor: 1, freight_mode: 'FIXO', freight_cost: 100, freight_distribution: 'PECA',
      items: [piece(), piece(), piece()]
    });
    const fr = q.items.map((i) => i.freight_cost);
    expect(fr).toEqual([33.34, 33.33, 33.33]);
    expect(fr.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 10);
    const materials = 3 * 100; // 1 m² x 0,5 = 0,5 m² x R$200 = R$100 por peça
    expect(q.material_cost).toBe(materials);
    expect(q.total_cost).toBe(400); // antes da correção: 300 (frete ignorado)
  });
  it('GLOBAL e PECA produzem o mesmo custo total', () => {
    const base = { pricing_method: 'MARGIN' as const, profit_margin: 30, freight_mode: 'FIXO' as const, freight_cost: 77.77, items: [piece(), piece({ quantity: 3 })] };
    expect(calculateFullQuote({ ...base, freight_distribution: 'GLOBAL' }).total_cost).toBe(calculateFullQuote({ ...base, freight_distribution: 'PECA' }).total_cost);
  });
});

describe('custos globais, quantidade e precisão', () => {
  it('inclui mão de obra e outros custos globais', () => {
    const q = calculateFullQuote({ pricing_method: 'MARKUP', markup_factor: 2, labor_cost_global: 50, other_cost_global: 25, items: [piece()] });
    expect(q.labor_cost).toBe(50);
    expect(q.other_cost).toBe(25);
    expect(q.total_cost).toBe(100 + 75);
    expect(q.final_total).toBe(350);
  });
  it('quantidade multiplica área e preço unitário = total / quantidade', () => {
    const q = calculateFullQuote({ pricing_method: 'MARKUP', markup_factor: 1.5, items: [piece({ quantity: 4 })] });
    expect(q.items[0].total_area_m2).toBe(2);
    expect(q.items[0].total_price).toBe(600);
    expect(q.items[0].unit_price).toBe(150);
  });
  it('muitas peças pequenas não acumulam erro de ponto flutuante', () => {
    const items = Array.from({ length: 200 }, () => piece({ length_cm: 33.3, width_cm: 7.7, material_price_per_m2: 123.45 }));
    const q = calculateFullQuote({ pricing_method: 'MARKUP', markup_factor: 1, items });
    const sum = q.items.reduce((a, i) => a + toCents(i.material_cost), 0);
    expect(toCents(q.material_cost)).toBe(sum);
    expect(Number.isInteger(toCents(q.final_total))).toBe(true);
  });
  it('entradas inválidas viram zero/limites seguros (sem NaN)', () => {
    const q = calculateFullQuote({ pricing_method: 'MARGIN', items: [piece({ length_cm: -5, width_cm: NaN, quantity: -2, material_price_per_m2: -10 })] });
    expect(q.final_total).toBe(0);
    expect(Number.isNaN(q.total_cost)).toBe(false);
    expect(q.items[0].quantity).toBe(1);
  });
});

describe('valor do material digitado manualmente', () => {
  it('substitui área × preço/m² e mantém margem, acabamentos e demais custos', () => {
    const base = calculateFullQuote({ pricing_method: 'MARGIN', profit_margin: 50, items: [piece({ length_cm: 200, width_cm: 60, quantity: 2 })] });
    expect(base.items[0].material_cost).toBe(480); // 2,4 m² × 200
    const manual = calculateFullQuote({ pricing_method: 'MARGIN', profit_margin: 50, items: [piece({ length_cm: 200, width_cm: 60, quantity: 2, manual_material_cost: 1000, cutting_cost: 50 })] });
    expect(manual.items[0].material_cost).toBe(1000);
    expect(manual.items[0].manual_material_cost).toBe(1000);
    expect(manual.total_cost).toBe(1050);
    expect(manual.final_total).toBe(2100); // custo 1050 / (1 − 50%)
  });

  it('sem valor manual (ou nulo) o cálculo original não muda; zero manual é respeitado', () => {
    const a = calculateFullQuote({ pricing_method: 'MARGIN', items: [piece()] });
    const b = calculateFullQuote({ pricing_method: 'MARGIN', items: [piece({ manual_material_cost: null })] });
    expect(b.final_total).toBe(a.final_total);
    expect(b.items[0].manual_material_cost).toBeNull();
    const zero = calculateFullQuote({ pricing_method: 'MARGIN', items: [piece({ manual_material_cost: 0 })] });
    expect(zero.items[0].material_cost).toBe(0);
  });

  it('arredonda em centavos e ignora valor inválido', () => {
    expect(calculateFullQuote({ pricing_method: 'MARGIN', items: [piece({ manual_material_cost: 123.456 })] }).items[0].material_cost).toBe(123.46);
    expect(calculateFullQuote({ pricing_method: 'MARGIN', items: [piece({ manual_material_cost: -5 })] }).items[0].manual_material_cost).toBeNull();
  });
});
