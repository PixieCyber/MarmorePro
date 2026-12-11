import type { Quote } from '../types';
import type { OptimizeResult } from './types';

export interface PlanCost {
  /** Chapas inteiras novas usadas (sobras do estoque não entram). */
  wholeSheets: number;
  /** Área das chapas inteiras, em m². */
  wholeAreaM2: number;
  /** Custo das chapas inteiras, em reais. */
  total: number;
  /** Custo por m² de peça realmente cortada. */
  perPieceM2: number;
}

const reais = (v: number): number => Math.round(v * 100) / 100;

/** Custo do plano: só as chapas inteiras custam; as sobras do estoque já foram pagas em outro serviço. */
export function planCost(result: OptimizeResult, pricePerM2: number): PlanCost {
  const inteiras = result.sheets.filter((s) => !s.fromStock);
  const wholeAreaM2 = inteiras.reduce((a, s) => a + (s.width * s.height) / 1e6, 0);
  const total = reais(wholeAreaM2 * Math.max(0, pricePerM2));
  const pecasM2 = result.pieceArea / 1e6;
  return { wholeSheets: inteiras.length, wholeAreaM2, total, perPieceM2: pecasM2 > 0 ? reais(total / pecasM2) : 0 };
}

/** Preço do m² sugerido: o do orçamento, quando todas as peças usam o mesmo preço. Senão 0 (você digita). */
export function defaultPricePerM2(quote: Pick<Quote, 'items'>): number {
  const precos = new Set((quote.items ?? []).map((it) => it.material_price_per_m2).filter((v) => v > 0));
  return precos.size === 1 ? [...precos][0] : 0;
}
