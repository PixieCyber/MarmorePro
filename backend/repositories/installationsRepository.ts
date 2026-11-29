import type { Installation, InstallationStatus } from '../types/index.js';
import { gsiInstallation, quotePK, SK, SK_PREFIX, stripInternal } from '../database/keys.js';
import { Item, Page, queryAll, queryPage, TxOp, tx, putItem } from '../database/ops.js';

export type InstallationRecord = Installation & { company_id: string };
const toInst = (item: Item): InstallationRecord => stripInternal(item) as unknown as InstallationRecord;

export function installationItem(companyId: string, i: InstallationRecord): Item {
  return {
    PK: quotePK(companyId, i.quote_id),
    SK: SK.installation(i.id),
    _type: 'INSTALLATION',
    ...i,
    company_id: companyId,
    ...gsiInstallation(companyId, i.status, i.scheduled_date, i.id),
    GSI3PK: `C#${companyId}#ID#${i.id}`,
    GSI3SK: 'INST'
  };
}

export const InstallationsRepository = {
  putOp: (companyId: string, i: InstallationRecord): TxOp => tx.put(installationItem(companyId, i)),
  deleteOp: (companyId: string, quoteId: string, id: string): TxOp => tx.delete({ PK: quotePK(companyId, quoteId), SK: SK.installation(id) }),

  async put(companyId: string, i: InstallationRecord): Promise<InstallationRecord> {
    await putItem(installationItem(companyId, i));
    return i;
  },

  async findById(companyId: string, id: string): Promise<InstallationRecord | undefined> {
    const page = await queryPage<Item>({ index: 'GSI3', pk: `C#${companyId}#ID#${id}`, sk: { beginsWith: 'INST' }, limit: 1 });
    return page.items[0] ? toInst(page.items[0]) : undefined;
  },

  async listByQuote(companyId: string, quoteId: string): Promise<InstallationRecord[]> {
    const items = await queryAll<Item>({ pk: quotePK(companyId, quoteId), sk: { beginsWith: SK_PREFIX.installation } });
    return items.map(toInst);
  },

  async list(
    companyId: string,
    opts: { status?: InstallationStatus; from?: string; to?: string; limit?: number; cursor?: string | null } = {}
  ): Promise<Page<InstallationRecord>> {
    const base = opts.status
      ? { index: 'GSI2' as const, pk: `C#${companyId}#ISTATUS#${opts.status}` }
      : { index: 'GSI1' as const, pk: `C#${companyId}#INSTALLS` };
    const sk = opts.from || opts.to ? { between: [opts.from ?? '0000-00-00', `${opts.to ?? '9999-12-31'}#~`] as [string, string] } : undefined;
    const page = await queryPage<Item>({ ...base, sk, limit: opts.limit, cursor: opts.cursor });
    return { items: page.items.map(toInst), next_cursor: page.next_cursor };
  }
};
