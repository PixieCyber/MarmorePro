import type {
  FreightDistribution,
  FreightMode,
  ItemFinishSelected,
  ItemServiceSelected,
  PricingMethod
} from '../types/index.js';
import { fromCents, mulDivRound, roundTo, toCents, toScaled } from './money.js';

/**
 * MOTOR DE CÁLCULO DE ORÇAMENTOS (fonte oficial dos valores – o navegador nunca decide preço).
 *
 * Regras comerciais preservadas do sistema original:
 *   área_peça (m²)       = comprimento_cm × largura_cm / 10.000          (4 casas)
 *   área_total (m²)      = área_peça × quantidade
 *   custo_material       = área_total × preço_m²   (ou o valor digitado à mão na peça, sem usar a área)
 *   acabamento/serviço   = POR_METRO: metros × preço | POR_M2: área_total × preço | FIXO/POR_UNIDADE: qtd × preço
 *   preço (MARGIN)       = custo / (1 − margem%)        (margem limitada a 0–99,99%)
 *   preço (MARKUP)       = custo × fator                (fator mínimo 1)
 *   frete                = FIXO/MANUAL: valor | POR_KM: km × valor/km
 *   preço final          = aplicado sobre o CUSTO TOTAL do orçamento (não soma dos itens)
 *
 * Correções em relação à versão anterior (ver docs/AUDITORIA.md):
 *   1. Frete distribuído por peça (PECA) agora entra no custo total – antes era ignorado no total.
 *   2. Frete por peça é dividido em centavos exatos (a soma das peças = frete total).
 *   3. Custos globais de mão de obra/outros (labor_cost_global/other_cost_global) agora são
 *      aceitos e persistidos pela camada de API (antes eram descartados).
 *   4. Funções puras: não alteram mais os objetos recebidos.
 *   5. Toda a aritmética usa inteiros (centavos / 1e-4 m²) – sem erro acumulado de ponto flutuante.
 */

export interface PieceInput {
  description: string;
  quantity: number;
  length_cm: number;
  width_cm: number;
  thickness_cm?: number;
  material_price_per_m2: number;
  /** Valor total do material digitado manualmente; quando informado, ignora área × preço/m². */
  manual_material_cost?: number | null;
  /** Peça com preço manual: o lucro (margem/markup) não é aplicado a ela. */
  manual_pricing?: boolean;
  /** Preço de venda total da peça digitado à mão (peça manual). Vazio = igual ao custo. */
  manual_price?: number | null;
  /** Área total (m²) da peça informada à mão; substitui comprimento × largura × quantidade. */
  manual_area_m2?: number | null;
  /** Metros lineares totais da peça informados à mão; usados nos acabamentos/serviços cobrados por metro. */
  manual_linear_m?: number | null;
  finishes?: ItemFinishSelected[];
  services?: ItemServiceSelected[];
  cutting_cost?: number;
  installation_cost?: number;
  labor_cost?: number;
  freight_cost?: number;
  other_cost?: number;
  profit_amount?: number;
  unit_price?: number;
  total_price?: number;
  notes?: string;
}

export interface QuoteCalculationParams {
  items: PieceInput[];
  pricing_method: PricingMethod;
  profit_margin?: number; // em % (ex.: 35)
  markup_factor?: number; // fator (ex.: 1.50)
  freight_mode?: FreightMode;
  freight_cost?: number;
  freight_distance_km?: number;
  freight_rate_per_km?: number;
  freight_distribution?: FreightDistribution;
  labor_cost_global?: number;
  other_cost_global?: number;
}

const AREA_SCALE = 10_000; // área em unidades de 1e-4 m²
const PPM = 1_000_000;

export const roundCurrency = (value: number): number => roundTo(value, 2);
export const roundArea = (value: number): number => roundTo(value, 4);

/** Número ≥ 0 informado, ou null quando vazio/inválido. */
const optional = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const nonNeg = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Área (em unidades de 1e-4 m²) de uma peça. */
function pieceAreaUnits(length_cm: number, width_cm: number): number {
  if (length_cm <= 0 || width_cm <= 0) return 0;
  // L e W em centésimos de cm → produto / 1e4 = unidades de 1e-4 m²
  return mulDivRound(toScaled(length_cm, 2), toScaled(width_cm, 2), 10_000);
}

/** Área de uma peça em m² (4 casas decimais). */
export function calculatePieceAreaM2(length_cm: number, width_cm: number): number {
  return pieceAreaUnits(length_cm, width_cm) / AREA_SCALE;
}

/** Área total (m²) de N peças iguais. */
export function calculateTotalAreaM2(length_cm: number, width_cm: number, quantity: number): number {
  return Math.round(pieceAreaUnits(length_cm, width_cm) * Math.max(1, quantity)) / AREA_SCALE;
}

/** Custo do material: área_total × preço/m² (em reais). */
export function calculateMaterialCost(totalAreaM2: number, pricePerM2: number): number {
  return fromCents(materialCostCents(Math.round(totalAreaM2 * AREA_SCALE), pricePerM2));
}

function materialCostCents(areaUnits: number, pricePerM2: number): number {
  return mulDivRound(areaUnits, toCents(pricePerM2), AREA_SCALE);
}

type Chargeable = { pricing_type: string; price: number; quantity: number };

/** Total (em centavos) de um acabamento/serviço selecionado. */
function chargeCents(c: Chargeable, length_cm: number, totalAreaUnits: number, pieceQty: number, linearM: number | null): number {
  const price = toCents(nonNeg(c.price));
  const qty = c.quantity > 0 ? c.quantity : 1;
  switch (c.pricing_type) {
    case 'POR_METRO':
      if (linearM !== null) return mulDivRound(toScaled(linearM, 3), price, 1000);
      if (c.quantity > 0) return mulDivRound(toScaled(c.quantity, 3), price, 1000);
      // sem metragem informada: usa o comprimento da peça × quantidade de peças
      return mulDivRound(toScaled((length_cm / 100) * pieceQty, 3), price, 1000);
    case 'POR_M2':
      return mulDivRound(totalAreaUnits, price, AREA_SCALE);
    case 'POR_UNIDADE':
    case 'FIXO':
    default:
      return mulDivRound(toScaled(qty, 3), price, 1000);
  }
}

/** Medida efetivamente cobrada de um acabamento/serviço (m, m² ou unidades). */
function appliedQuantity(c: Chargeable, length_cm: number, totalAreaUnits: number, pieceQty: number, linearM: number | null): number {
  switch (c.pricing_type) {
    case 'POR_METRO':
      return linearM !== null ? linearM : c.quantity > 0 ? c.quantity : Math.round((length_cm / 100) * pieceQty * 1000) / 1000;
    case 'POR_M2':
      return totalAreaUnits / AREA_SCALE;
    default:
      return c.quantity > 0 ? c.quantity : 1;
  }
}

function priceItems<T extends Chargeable & { total: number }>(
  list: T[] = [],
  length_cm: number,
  totalAreaUnits: number,
  pieceQty: number,
  linearM: number | null = null
): { list: T[]; totalCents: number } {
  let totalCents = 0;
  const out = list.map((entry) => {
    const cents = chargeCents(entry, length_cm, totalAreaUnits, pieceQty, linearM);
    totalCents += cents;
    return { ...entry, applied_quantity: appliedQuantity(entry, length_cm, totalAreaUnits, pieceQty, linearM), total: fromCents(cents) };
  });
  return { list: out, totalCents };
}

/** Custo total (R$) dos acabamentos de uma peça. */
export function calculateFinishesCost(finishes: ItemFinishSelected[] = [], length_cm = 0, totalAreaM2 = 0, quantity = 1): number {
  return fromCents(priceItems(finishes, length_cm, Math.round(totalAreaM2 * AREA_SCALE), quantity).totalCents);
}

/** Custo total (R$) dos serviços de uma peça. */
export function calculateServicesCost(services: ItemServiceSelected[] = [], length_cm = 0, totalAreaM2 = 0, quantity = 1): number {
  return fromCents(priceItems(services, length_cm, Math.round(totalAreaM2 * AREA_SCALE), quantity).totalCents);
}

function freightCents(mode: FreightMode, flat = 0, km = 0, ratePerKm = 0): number {
  if (mode === 'POR_KM') return mulDivRound(toScaled(nonNeg(km), 3), toCents(nonNeg(ratePerKm)), 1000);
  return toCents(nonNeg(flat));
}

export function calculateFreight(mode: FreightMode, flatCost = 0, distanceKm = 0, ratePerKm = 0): number {
  return fromCents(freightCents(mode, flatCost, distanceKm, ratePerKm));
}

function profitCents(costCents: number, method: PricingMethod, marginPercent: number, markupFactor: number) {
  if (costCents <= 0) return { saleCents: 0, profitCents: 0 };
  let saleCents: number;
  if (method === 'MARGIN') {
    const marginPpm = toScaled(Math.min(99.99, Math.max(0, marginPercent)), 4); // % → ppm (1e6 = 100%)
    const denom = PPM - marginPpm;
    saleCents = denom <= 0 ? costCents : mulDivRound(costCents, PPM, denom);
  } else {
    saleCents = mulDivRound(costCents, toScaled(Math.max(1, markupFactor), 6), PPM);
  }
  return { saleCents, profitCents: Math.max(0, saleCents - costCents) };
}

/**
 * Aplica margem ou markup a um custo.
 *   MARGIN: preço = custo / (1 − margem/100)
 *   MARKUP: preço = custo × fator
 */
export function applyProfit(
  cost: number,
  method: PricingMethod,
  marginPercent = 30,
  markupFactor = 1.4
): { salePrice: number; profitAmount: number } {
  const r = profitCents(toCents(cost), method, marginPercent, markupFactor);
  return { salePrice: fromCents(r.saleCents), profitAmount: fromCents(r.profitCents) };
}

/** Recalcula o orçamento completo: peças, custos, frete, totais e preço final. */
export function calculateFullQuote(params: QuoteCalculationParams) {
  const {
    items = [],
    pricing_method = 'MARGIN',
    profit_margin = 35,
    markup_factor = 1.5,
    freight_mode = 'FIXO',
    freight_cost = 0,
    freight_distance_km = 0,
    freight_rate_per_km = 0,
    freight_distribution = 'GLOBAL',
    labor_cost_global = 0,
    other_cost_global = 0
  } = params;

  const quoteFreight = freightCents(freight_mode, freight_cost, freight_distance_km, freight_rate_per_km);

  // Distribuição exata do frete por peça (centavos restantes vão para as primeiras peças).
  const n = items.length;
  const perPiece = (idx: number): number => {
    if (freight_distribution !== 'PECA' || n === 0) return 0;
    const base = Math.floor(quoteFreight / n);
    const remainder = quoteFreight - base * n;
    return base + (idx < remainder ? 1 : 0);
  };

  let material = 0, finishing = 0, service = 0, cutting = 0, installation = 0;
  let labor = toCents(nonNeg(labor_cost_global));
  let other = toCents(nonNeg(other_cost_global));
  let itemFreightTotal = 0;
  let manualItemsSale = 0;
  let manualItemsCost = 0;
  let areaUnitsTotal = 0;

  const processedItems = items.map((item, idx) => {
    const qty = Math.max(1, nonNeg(item.quantity) || 1);
    const length_cm = nonNeg(item.length_cm);
    const width_cm = nonNeg(item.width_cm);
    const thickness_cm = nonNeg(item.thickness_cm) || 2;
    const pricePerM2 = nonNeg(item.material_price_per_m2);

    const singleUnits = pieceAreaUnits(length_cm, width_cm);
    const typedArea = optional(item.manual_area_m2);
    const typedLinear = optional(item.manual_linear_m);
    const totalUnits = typedArea !== null ? Math.round(typedArea * AREA_SCALE) : Math.round(singleUnits * qty);
    areaUnitsTotal += totalUnits;

    const manualMaterial = item.manual_material_cost !== null && item.manual_material_cost !== undefined && Number.isFinite(Number(item.manual_material_cost)) && Number(item.manual_material_cost) >= 0
      ? Number(item.manual_material_cost)
      : null;
    const itemMaterial = manualMaterial !== null ? toCents(manualMaterial) : materialCostCents(totalUnits, pricePerM2);
    const fin = priceItems(item.finishes as (ItemFinishSelected[] | undefined), length_cm, totalUnits, qty, typedLinear);
    const srv = priceItems(item.services as (ItemServiceSelected[] | undefined), length_cm, totalUnits, qty, typedLinear);
    const itemCutting = toCents(nonNeg(item.cutting_cost));
    const itemInstall = toCents(nonNeg(item.installation_cost));
    const itemLabor = toCents(nonNeg(item.labor_cost));
    const itemOther = toCents(nonNeg(item.other_cost));
    const itemFreight = perPiece(idx);

    const itemCost = itemMaterial + fin.totalCents + srv.totalCents + itemCutting + itemInstall + itemLabor + itemFreight + itemOther;
    const typedPrice = item.manual_price !== null && item.manual_price !== undefined && Number.isFinite(Number(item.manual_price)) && Number(item.manual_price) >= 0
      ? Number(item.manual_price)
      : null;
    // Peça manual (ou método MANUAL antigo): sem lucro automático. As demais seguem a margem/markup.
    const isManual = item.manual_pricing === true || pricing_method === 'MANUAL';
    const sale = isManual
      ? { saleCents: typedPrice !== null ? toCents(typedPrice) : itemCost, profitCents: 0 }
      : profitCents(itemCost, pricing_method, profit_margin, markup_factor);
    if (isManual) {
      sale.profitCents = sale.saleCents - itemCost;
      manualItemsSale += sale.saleCents;
      manualItemsCost += itemCost;
    }

    material += itemMaterial;
    finishing += fin.totalCents;
    service += srv.totalCents;
    cutting += itemCutting;
    installation += itemInstall;
    labor += itemLabor;
    other += itemOther;
    itemFreightTotal += itemFreight;

    return {
      ...item,
      quantity: qty,
      length_cm,
      width_cm,
      thickness_cm,
      area_m2: totalUnits / qty / AREA_SCALE,
      manual_area_m2: typedArea,
      manual_linear_m: typedLinear,
      total_area_m2: totalUnits / AREA_SCALE,
      material_price_per_m2: pricePerM2,
      manual_material_cost: manualMaterial,
      manual_pricing: isManual,
      manual_price: isManual && item.manual_price !== null && item.manual_price !== undefined ? Number(item.manual_price) : null,
      finishes: fin.list,
      services: srv.list,
      material_cost: fromCents(itemMaterial),
      finishing_cost: fromCents(fin.totalCents),
      service_cost: fromCents(srv.totalCents),
      cutting_cost: fromCents(itemCutting),
      installation_cost: fromCents(itemInstall),
      labor_cost: fromCents(itemLabor),
      freight_cost: fromCents(itemFreight),
      other_cost: fromCents(itemOther),
      total_cost: fromCents(itemCost),
      profit_amount: fromCents(sale.profitCents),
      unit_price: fromCents(mulDivRound(sale.saleCents, 1000, toScaled(qty, 3))),
      total_price: fromCents(sale.saleCents)
    };
  });

  const itemsCost = material + finishing + service + cutting + installation + labor + other;
  // PECA: frete já está dentro do custo de cada peça → soma aqui. GLOBAL: soma o frete único.
  const quoteTotalCost = itemsCost + (freight_distribution === 'GLOBAL' ? quoteFreight : itemFreightTotal);
  // Peças manuais entram pelo preço digitado; o restante (peças automáticas + custos globais) recebe margem/markup.
  const automaticCost = quoteTotalCost - manualItemsCost;
  const automaticSale = pricing_method === 'MANUAL'
    ? automaticCost
    : profitCents(automaticCost, pricing_method, profit_margin, markup_factor).saleCents;
  const totalSale = manualItemsSale + automaticSale;
  const total = { saleCents: totalSale, profitCents: totalSale - quoteTotalCost };

  return {
    items: processedItems,
    pricing_method,
    profit_margin,
    markup_factor,
    subtotal: fromCents(total.saleCents),
    material_cost: fromCents(material),
    finishing_cost: fromCents(finishing),
    service_cost: fromCents(service),
    cutting_cost: fromCents(cutting),
    installation_cost: fromCents(installation),
    labor_cost: fromCents(labor),
    freight_mode,
    freight_cost: fromCents(quoteFreight),
    freight_distance_km,
    freight_rate_per_km,
    freight_distribution,
    other_cost: fromCents(other),
    labor_cost_global: fromCents(toCents(nonNeg(labor_cost_global))),
    other_cost_global: fromCents(toCents(nonNeg(other_cost_global))),
    total_cost: fromCents(quoteTotalCost),
    profit_amount: fromCents(total.profitCents),
    final_total: fromCents(total.saleCents),
    total_area_m2: areaUnitsTotal / AREA_SCALE
  };
}

export type CalculatedQuote = ReturnType<typeof calculateFullQuote>;
