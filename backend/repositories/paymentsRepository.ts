import type { QuotePayment, PaymentStatus } from '../types/index.js';
import { gsiPayment, quotePK, SK, SK_PREFIX, stripInternal } from '../database/keys.js';
import { Item, Page, queryAll, queryPage, TxOp, tx } from '../database/ops.js';

export interface PaymentRecord extends QuotePayment {
  company_id: string;
  quote_number?: string;
  customer_name?: string;
}

const toPayment = (item: Item): PaymentRecord => stripInternal(item) as unknown as PaymentRecord;

export function paymentItem(companyId: string, p: PaymentRecord): Item {
  return {
    PK: quotePK(companyId, p.quote_id),
    SK: SK.payment(p.id),
    _type: 'PAYMENT',
    ...p,
    company_id: companyId,
    ...gsiPayment(companyId, p.status, p.due_date, p.id),
    // Índice de localização por id (GSI3) – permite PATCH /payments/:id sem conhecer o orçamento.
    GSI3PK: `C#${companyId}#ID#${p.id}`,
    GSI3SK: 'PAY'
  };
}

export const PaymentsRepository = {
  putOp: (companyId: string, p: PaymentRecord): TxOp => tx.put(paymentItem(companyId, p)),
  deleteOp: (companyId: string, quoteId: string, id: string): TxOp => tx.delete({ PK: quotePK(companyId, quoteId), SK: SK.payment(id) }),

  async findById(companyId: string, id: string): Promise<PaymentRecord | undefined> {
    const page = await queryPage<Item>({ index: 'GSI3', pk: `C#${companyId}#ID#${id}`, sk: { beginsWith: 'PAY' }, limit: 1 });
    return page.items[0] ? toPayment(page.items[0]) : undefined;
  },

  async listByQuote(companyId: string, quoteId: string): Promise<PaymentRecord[]> {
    const items = await queryAll<Item>({ pk: quotePK(companyId, quoteId), sk: { beginsWith: SK_PREFIX.payment } });
    return items.map(toPayment).sort((a, b) => a.due_date.localeCompare(b.due_date));
  },

  /** Pagamentos da empresa por vencimento (GSI1), com intervalo e status opcionais. */
  async list(
    companyId: string,
    opts: { status?: PaymentStatus; from?: string; to?: string; limit?: number; cursor?: string | null; forward?: boolean } = {}
  ): Promise<Page<PaymentRecord>> {
    const base = opts.status
      ? { index: 'GSI2' as const, pk: `C#${companyId}#PSTATUS#${opts.status}` }
      : { index: 'GSI1' as const, pk: `C#${companyId}#PAYMENTS` };
    const sk = opts.from || opts.to ? { between: [opts.from ?? '0000-00-00', `${opts.to ?? '9999-12-31'}#~`] as [string, string] } : undefined;
    const page = await queryPage<Item>({ ...base, sk, forward: opts.forward ?? true, limit: opts.limit, cursor: opts.cursor });
    return { items: page.items.map(toPayment), next_cursor: page.next_cursor };
  },

  /** Todos os pagamentos em aberto (PENDENTE/PARCIAL) – base para "a receber" e "atrasados". */
  async listOpen(companyId: string): Promise<PaymentRecord[]> {
    const [pend, parc] = await Promise.all([
      queryAll<Item>({ index: 'GSI2', pk: `C#${companyId}#PSTATUS#PENDENTE` }),
      queryAll<Item>({ index: 'GSI2', pk: `C#${companyId}#PSTATUS#PARCIAL` })
    ]);
    return [...pend, ...parc].map(toPayment);
  }
};
