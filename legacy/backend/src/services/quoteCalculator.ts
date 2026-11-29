import { 
  ItemFinishSelected, 
  ItemServiceSelected, 
  PricingMethod, 
  FreightMode, 
  FreightDistribution 
} from '../types/index.js';

export interface PieceInput {
  description: string;
  quantity: number;
  length_cm: number;
  width_cm: number;
  thickness_cm?: number;
  material_price_per_m2: number;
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
  profit_margin?: number; // In % (e.g. 35)
  markup_factor?: number; // In factor (e.g. 1.50)
  freight_mode?: FreightMode;
  freight_cost?: number;
  freight_distance_km?: number;
  freight_rate_per_km?: number;
  freight_distribution?: FreightDistribution;
  labor_cost_global?: number;
  other_cost_global?: number;
}

/**
 * Precision helpers to prevent floating point inaccuracies
 */
export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundArea(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/**
 * Calculate single piece area in m²
 * Formula: comprimento_cm * largura_cm / 10000
 */
export function calculatePieceAreaM2(length_cm: number, width_cm: number): number {
  if (length_cm <= 0 || width_cm <= 0) return 0;
  return roundArea((length_cm * width_cm) / 10000);
}

/**
 * Calculate total area for N pieces
 */
export function calculateTotalAreaM2(length_cm: number, width_cm: number, quantity: number): number {
  const singleArea = calculatePieceAreaM2(length_cm, width_cm);
  return roundArea(singleArea * Math.max(1, quantity));
}

/**
 * Calculate material cost for an item
 * Formula: area_total_m2 * preco_material_m2
 */
export function calculateMaterialCost(totalAreaM2: number, pricePerM2: number): number {
  return roundCurrency(totalAreaM2 * pricePerM2);
}

/**
 * Calculate cost of selected finishes
 */
export function calculateFinishesCost(finishes: ItemFinishSelected[] = [], length_cm: number = 0, totalAreaM2: number = 0, quantity: number = 1): number {
  let total = 0;
  for (const finish of finishes) {
    let finishItemTotal = 0;
    const qty = finish.quantity > 0 ? finish.quantity : 1;
    const price = finish.price || 0;

    switch (finish.pricing_type) {
      case 'POR_METRO':
        // If finish quantity specified in meters, use qty * price. Else default to piece length in meters * quantity
        if (finish.quantity && finish.quantity > 0) {
          finishItemTotal = finish.quantity * price;
        } else {
          const lengthM = (length_cm / 100) * quantity;
          finishItemTotal = lengthM * price;
        }
        break;
      case 'POR_M2':
        finishItemTotal = totalAreaM2 * price;
        break;
      case 'POR_UNIDADE':
      case 'FIXO':
      default:
        finishItemTotal = qty * price;
        break;
    }
    finish.total = roundCurrency(finishItemTotal);
    total += finish.total;
  }
  return roundCurrency(total);
}

/**
 * Calculate cost of selected services (furos, recortes, etc.)
 */
export function calculateServicesCost(services: ItemServiceSelected[] = [], length_cm: number = 0, totalAreaM2: number = 0, quantity: number = 1): number {
  let total = 0;
  for (const srv of services) {
    let srvItemTotal = 0;
    const qty = srv.quantity > 0 ? srv.quantity : 1;
    const price = srv.price || 0;

    switch (srv.pricing_type) {
      case 'POR_METRO':
        if (srv.quantity && srv.quantity > 0) {
          srvItemTotal = srv.quantity * price;
        } else {
          srvItemTotal = (length_cm / 100) * quantity * price;
        }
        break;
      case 'POR_M2':
        srvItemTotal = totalAreaM2 * price;
        break;
      case 'POR_UNIDADE':
      case 'FIXO':
      default:
        srvItemTotal = qty * price;
        break;
    }
    srv.total = roundCurrency(srvItemTotal);
    total += srv.total;
  }
  return roundCurrency(total);
}

/**
 * Freight Calculator based on Mode
 */
export function calculateFreight(mode: FreightMode, flatCost = 0, distanceKm = 0, ratePerKm = 0): number {
  switch (mode) {
    case 'POR_KM':
      return roundCurrency(Math.max(0, distanceKm) * Math.max(0, ratePerKm));
    case 'MANUAL':
    case 'FIXO':
    default:
      return roundCurrency(Math.max(0, flatCost));
  }
}

/**
 * Apply Profit Margin or Markup to a cost
 * 
 * MARGIN FORMULA:
 * preco_venda = custo / (1 - (margem / 100))
 * 
 * MARKUP FORMULA:
 * preco_venda = custo * markup_factor
 */
export function applyProfit(
  cost: number, 
  method: PricingMethod, 
  marginPercent: number = 30, 
  markupFactor: number = 1.4
): { salePrice: number; profitAmount: number } {
  if (cost <= 0) {
    return { salePrice: 0, profitAmount: 0 };
  }

  let salePrice = 0;
  if (method === 'MARGIN') {
    // Valid margin: between 0 and 99.99%
    const safeMargin = Math.min(99.99, Math.max(0, marginPercent));
    const factor = 1 - (safeMargin / 100);
    if (factor <= 0) {
      salePrice = cost;
    } else {
      salePrice = roundCurrency(cost / factor);
    }
  } else {
    // Markup mode
    const safeMarkup = Math.max(1, markupFactor);
    salePrice = roundCurrency(cost * safeMarkup);
  }

  const profitAmount = roundCurrency(Math.max(0, salePrice - cost));
  return { salePrice, profitAmount };
}

/**
 * Full Quote Recalculation Engine
 * Recalculates all items, sub-costs, freight distribution, and global quote totals.
 */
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

  // 1. Calculate freight
  const calculatedFreightCost = calculateFreight(
    freight_mode,
    freight_cost,
    freight_distance_km,
    freight_rate_per_km
  );

  let totalMaterialCost = 0;
  let totalFinishingCost = 0;
  let totalServiceCost = 0;
  let totalCuttingCost = 0;
  let totalInstallationCost = 0;
  let totalLaborCost = labor_cost_global || 0;
  let totalOtherCost = other_cost_global || 0;
  let totalAreaAllPieces = 0;

  // Process items
  const processedItems = items.map((item) => {
    const qty = Math.max(1, item.quantity || 1);
    const length_cm = Math.max(0, item.length_cm || 0);
    const width_cm = Math.max(0, item.width_cm || 0);
    const thickness_cm = item.thickness_cm || 2;
    const pricePerM2 = Math.max(0, item.material_price_per_m2 || 0);

    const singleAreaM2 = calculatePieceAreaM2(length_cm, width_cm);
    const itemTotalAreaM2 = calculateTotalAreaM2(length_cm, width_cm, qty);
    totalAreaAllPieces += itemTotalAreaM2;

    const itemMaterialCost = calculateMaterialCost(itemTotalAreaM2, pricePerM2);
    const itemFinishingCost = calculateFinishesCost(item.finishes, length_cm, itemTotalAreaM2, qty);
    const itemServiceCost = calculateServicesCost(item.services, length_cm, itemTotalAreaM2, qty);
    const itemCuttingCost = roundCurrency(item.cutting_cost || 0);
    const itemInstallationCost = roundCurrency(item.installation_cost || 0);
    const itemLaborCost = roundCurrency(item.labor_cost || 0);
    const itemOtherCost = roundCurrency(item.other_cost || 0);

    // Freight per piece if distributed
    let itemFreightCost = 0;
    if (freight_distribution === 'PECA' && items.length > 0) {
      itemFreightCost = roundCurrency(calculatedFreightCost / items.length);
    }

    const itemTotalCost = roundCurrency(
      itemMaterialCost +
      itemFinishingCost +
      itemServiceCost +
      itemCuttingCost +
      itemInstallationCost +
      itemLaborCost +
      itemFreightCost +
      itemOtherCost
    );

    // Apply profit to item
    const { salePrice: itemTotalPrice, profitAmount: itemProfitAmount } = applyProfit(
      itemTotalCost,
      pricing_method,
      profit_margin,
      markup_factor
    );

    const itemUnitPrice = roundCurrency(itemTotalPrice / qty);

    totalMaterialCost += itemMaterialCost;
    totalFinishingCost += itemFinishingCost;
    totalServiceCost += itemServiceCost;
    totalCuttingCost += itemCuttingCost;
    totalInstallationCost += itemInstallationCost;
    totalLaborCost += itemLaborCost;
    totalOtherCost += itemOtherCost;

    return {
      ...item,
      quantity: qty,
      length_cm,
      width_cm,
      thickness_cm,
      area_m2: singleAreaM2,
      total_area_m2: itemTotalAreaM2,
      material_price_per_m2: pricePerM2,
      material_cost: itemMaterialCost,
      finishing_cost: itemFinishingCost,
      service_cost: itemServiceCost,
      cutting_cost: itemCuttingCost,
      installation_cost: itemInstallationCost,
      labor_cost: itemLaborCost,
      freight_cost: itemFreightCost,
      other_cost: itemOtherCost,
      total_cost: itemTotalCost,
      profit_amount: itemProfitAmount,
      unit_price: itemUnitPrice,
      total_price: itemTotalPrice
    };
  });

  // Calculate quote level totals
  const totalItemsCost = roundCurrency(
    totalMaterialCost +
    totalFinishingCost +
    totalServiceCost +
    totalCuttingCost +
    totalInstallationCost +
    totalLaborCost +
    totalOtherCost
  );

  const finalFreightCost = calculatedFreightCost;
  const quoteTotalCost = roundCurrency(
    totalItemsCost + (freight_distribution === 'GLOBAL' ? finalFreightCost : 0)
  );

  // Global Sale Price and Profit
  const { salePrice: finalTotal, profitAmount: totalProfitAmount } = applyProfit(
    quoteTotalCost,
    pricing_method,
    profit_margin,
    markup_factor
  );

  return {
    items: processedItems,
    pricing_method,
    profit_margin,
    markup_factor,
    subtotal: finalTotal, // Base subtotal
    material_cost: roundCurrency(totalMaterialCost),
    finishing_cost: roundCurrency(totalFinishingCost),
    service_cost: roundCurrency(totalServiceCost),
    cutting_cost: roundCurrency(totalCuttingCost),
    installation_cost: roundCurrency(totalInstallationCost),
    labor_cost: roundCurrency(totalLaborCost),
    freight_mode,
    freight_cost: finalFreightCost,
    freight_distance_km,
    freight_rate_per_km,
    freight_distribution,
    other_cost: roundCurrency(totalOtherCost),
    total_cost: quoteTotalCost,
    profit_amount: totalProfitAmount,
    final_total: finalTotal,
    total_area_m2: roundArea(totalAreaAllPieces)
  };
}
