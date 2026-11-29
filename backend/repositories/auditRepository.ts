import type { AuditLog } from '../types/index.js';
import { auditPK, stripInternal } from '../database/keys.js';
import { decodeCursor, encodeCursor, Item, newId, nowIso, Page, putItem, queryPage, TxOp, tx } from '../database/ops.js';

const SENSITIVE = /password|hash|token|secret/i;

/** Remove campos sensíveis antes de gravar em auditoria. */
export function scrub(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== 'object' || depth > 5) return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => scrub(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE.test(k)) continue;
    out[k] = scrub(v, depth + 1);
  }
  return out;
}

export type AuditInput = Omit<AuditLog, 'id' | 'created_at'>;

export function buildAuditItem(input: AuditInput, now = nowIso()): Item {
  const id = newId('aud');
  return {
    PK: auditPK(input.company_id, now.slice(0, 7)),
    SK: `${now}#${id}`,
    _type: 'AUDIT',
    ...input,
    old_data: scrub(input.old_data),
    new_data: scrub(input.new_data),
    id,
    created_at: now
  };
}

export function auditTxOp(input: AuditInput): TxOp {
  return tx.putNew(buildAuditItem(input));
}

const MAX_MONTHS_BACK = 36;

function monthKey(offsetFromNow: number): string {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - offsetFromNow);
  return d.toISOString().slice(0, 7);
}

export const AuditLogsRepository = {
  /** Registro "best effort": falha de auditoria é reportada no log do servidor, mas não derruba a requisição. */
  async log(input: AuditInput): Promise<void> {
    try {
      await putItem(buildAuditItem(input));
    } catch (err) {
      console.error('[audit] falha ao gravar log de auditoria', err);
    }
  },

  /** Lista mais recentes primeiro, atravessando as partições mensais. */
  async list(companyId: string, opts: { limit?: number; cursor?: string | null; entity?: string } = {}): Promise<Page<AuditLog>> {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
    const state = (decodeCursor(opts.cursor) as { m: number; k?: Record<string, unknown> } | undefined) ?? { m: 0 };
    const items: AuditLog[] = [];
    let m = state.m;
    let inner: Record<string, unknown> | undefined = state.k;

    while (m < MAX_MONTHS_BACK && items.length < limit) {
      const remaining = limit - items.length;
      // cursor interno reaproveita o formato assinado
      const page: Page<Item> = await queryPage<Item>({
        pk: auditPK(companyId, monthKey(m)),
        forward: false,
        limit: remaining,
        cursor: inner ? encodeCursor(inner) : undefined,
        filter: opts.entity ? { expression: '#e = :e', names: { '#e': 'entity' }, values: { ':e': opts.entity } } : undefined
      });
      items.push(...page.items.map((i) => stripInternal(i) as unknown as AuditLog));
      if (page.next_cursor) {
        inner = decodeCursor(page.next_cursor);
        if (items.length >= limit) return { items, next_cursor: encodeCursor({ m, k: inner }) };
      } else {
        m += 1;
        inner = undefined;
      }
    }
    return { items, next_cursor: m < MAX_MONTHS_BACK && items.length >= limit ? encodeCursor({ m, k: inner }) : null };
  }
};
