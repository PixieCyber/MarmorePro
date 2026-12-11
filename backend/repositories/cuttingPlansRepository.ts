import type { CuttingPlan } from '../types/index.js';
import { gsiCuttingPlan, quotePK, SK, stripInternal } from '../database/keys.js';
import { deleteItem, getItem, Item, Page, putItem, queryPage } from '../database/ops.js';

export type CuttingPlanRecord = CuttingPlan & { company_id: string };

const toPlan = (item: Item): CuttingPlan => {
  const { company_id: _company, ...plan } = stripInternal(item) as unknown as CuttingPlanRecord;
  return plan;
};

export const CuttingPlansRepository = {
  async get(companyId: string, quoteId: string): Promise<CuttingPlan | undefined> {
    const item = await getItem({ PK: quotePK(companyId, quoteId), SK: SK.cuttingPlan }, true);
    return item ? toPlan(item) : undefined;
  },

  async put(companyId: string, plan: CuttingPlan): Promise<CuttingPlan> {
    await putItem({
      PK: quotePK(companyId, plan.quote_id),
      SK: SK.cuttingPlan,
      _type: 'CUTTING_PLAN',
      ...plan,
      company_id: companyId,
      ...gsiCuttingPlan(companyId, plan.updated_at, plan.quote_id)
    });
    return plan;
  },

  async remove(companyId: string, quoteId: string): Promise<void> {
    await deleteItem({ PK: quotePK(companyId, quoteId), SK: SK.cuttingPlan });
  },

  /** Planos da empresa, do mais recente para o mais antigo. */
  async list(companyId: string, opts: { limit?: number; cursor?: string | null } = {}): Promise<Page<CuttingPlan>> {
    const page = await queryPage<Item>({ index: 'GSI1', pk: `C#${companyId}#CUTPLANS`, forward: false, limit: opts.limit, cursor: opts.cursor });
    return { items: page.items.map(toPlan), next_cursor: page.next_cursor };
  }
};
