import type { Finish, Material, ServiceItem } from '../types/index.js';
import { badRequest } from '../core/errors.js';
import { queryAll } from '../database/ops.js';
import { companyPK, SK_PREFIX, stripInternal } from '../database/keys.js';
import type { PieceInput } from './quoteCalculator.js';

type Raw = Record<string, any>;

export interface CatalogLookup {
  materials: Map<string, Material>;
  finishes: Map<string, Finish>;
  services: Map<string, ServiceItem>;
}

/** Carrega os três catálogos da empresa (coleções pequenas) para resolver preços no servidor. */
export async function loadCatalogs(companyId: string): Promise<CatalogLookup> {
  const load = async <T extends { id: string }>(prefix: string) =>
    new Map((await queryAll<Raw>({ pk: companyPK(companyId), sk: { beginsWith: prefix } })).map((i) => {
      const v = stripInternal(i) as unknown as T;
      return [v.id, v] as const;
    }));
  const [materials, finishes, services] = await Promise.all([
    load<Material>(SK_PREFIX.material),
    load<Finish>(SK_PREFIX.finish),
    load<ServiceItem>(SK_PREFIX.service)
  ]);
  return { materials, finishes, services };
}

export interface RawItemInput {
  id?: string;
  material_id?: string;
  description?: string;
  quantity?: number;
  length_cm?: number;
  width_cm?: number;
  thickness_cm?: number;
  material_price_per_m2?: number;
  manual_material_cost?: number | null;
  manual_pricing?: boolean;
  manual_price?: number | null;
  manual_area_m2?: number | null;
  manual_linear_m?: number | null;
  finishes?: { finish_id: string; price?: number; quantity?: number }[];
  services?: { service_id: string; price?: number; quantity?: number }[];
  cutting_cost?: number;
  installation_cost?: number;
  labor_cost?: number;
  other_cost?: number;
  notes?: string;
}

/**
 * Converte a entrada da API em entrada do motor de cálculo.
 * Nome, tipo de cobrança e unidade vêm SEMPRE do catálogo da empresa. O preço unitário vem do
 * catálogo, a menos que o usuário tenha negociado um valor específico para aquela peça
 * (regra comercial original: preço informado > 0 prevalece).
 */
export function resolveItems(items: RawItemInput[], lookup: CatalogLookup, opts: { requireMaterial: boolean }): (PieceInput & { id?: string; material_id: string; material_name?: string })[] {
  return items.map((it, idx) => {
    const label = it.description || `peça ${idx + 1}`;
    const material = it.material_id ? lookup.materials.get(it.material_id) : undefined;
    if (opts.requireMaterial && !material) throw badRequest(`Material não encontrado para a peça "${label}".`);

    const finishes = (it.finishes || []).map((f) => {
      const cat = lookup.finishes.get(f.finish_id);
      if (!cat) throw badRequest(`Acabamento não encontrado na peça "${label}".`);
      return {
        finish_id: cat.id,
        name: cat.name,
        pricing_type: cat.pricing_type,
        unit: cat.unit,
        price: f.price !== undefined && f.price > 0 ? f.price : cat.price,
        quantity: f.quantity ?? (cat.pricing_type === 'POR_METRO' ? 0 : 1),
        total: 0
      };
    });
    const services = (it.services || []).map((s) => {
      const cat = lookup.services.get(s.service_id);
      if (!cat) throw badRequest(`Serviço não encontrado na peça "${label}".`);
      return {
        service_id: cat.id,
        name: cat.name,
        pricing_type: cat.pricing_type,
        unit: cat.unit,
        price: s.price !== undefined && s.price > 0 ? s.price : cat.price,
        quantity: s.quantity ?? (cat.pricing_type === 'POR_METRO' ? 0 : 1),
        total: 0
      };
    });

    return {
      id: it.id,
      material_id: it.material_id || '',
      material_name: material?.name,
      description: it.description || '',
      quantity: it.quantity ?? 1,
      length_cm: it.length_cm ?? 0,
      width_cm: it.width_cm ?? 0,
      thickness_cm: it.thickness_cm,
      material_price_per_m2: it.material_price_per_m2 && it.material_price_per_m2 > 0 ? it.material_price_per_m2 : (material?.price_per_m2 ?? 0),
      manual_material_cost: it.manual_material_cost ?? null,
      manual_pricing: it.manual_pricing === true,
      manual_price: it.manual_price ?? null,
      manual_area_m2: it.manual_area_m2 ?? null,
      manual_linear_m: it.manual_linear_m ?? null,
      finishes,
      services,
      cutting_cost: it.cutting_cost,
      installation_cost: it.installation_cost,
      labor_cost: it.labor_cost,
      other_cost: it.other_cost,
      notes: it.notes
    };
  });
}
