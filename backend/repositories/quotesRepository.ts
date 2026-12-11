import type { Installation, Quote, QuotePayment, QuoteStatus } from '../types/index.js';
import { companyPK, gsiQuote, quotePK, SK, SK_PREFIX, stripInternal } from '../database/keys.js';
import { batchDelete, getItem, Item, newId, nowIso, Page, queryAll, queryPage, TxOp, tx, updateItem } from '../database/ops.js';
import { normalizeSearch } from './entityRepository.js';
import { notFound } from '../core/errors.js';
import type { PaymentRecord } from './paymentsRepository.js';
import type { InstallationRecord } from './installationsRepository.js';

export type QuoteCore = Omit<Quote, 'payments' | 'installation'>;
export type QuoteSummary = Omit<Quote, 'items' | 'payments' | 'installation'> & { items_count: number };

export interface QuoteHistoryEntry {
  id: string;
  quote_id: string;
  action: string;
  user_id?: string;
  user_name?: string;
  summary?: string;
  old_data?: unknown;
  new_data?: unknown;
  created_at: string;
}

export interface QuoteAggregate {
  quote: QuoteCore;
  payments: PaymentRecord[];
  installations: InstallationRecord[];
  history: QuoteHistoryEntry[];
}

export interface QuoteFilters {
  query?: string;
  customer_id?: string;
  status?: QuoteStatus;
  startDate?: string;
  endDate?: string;
  minValue?: number;
  maxValue?: number;
  limit?: number;
  cursor?: string | null;
}

export function quoteMetaItem(q: QuoteCore): Item {
  return {
    PK: quotePK(q.company_id, q.id),
    SK: SK.quoteMeta,
    _type: 'QUOTE',
    ...q,
    search: normalizeSearch(`${q.quote_number} ${q.customer?.name ?? ''}`),
    ...gsiQuote(q.company_id, q.status, q.issue_date, q.id, q.customer_id)
  };
}

function toCore(item: Item): QuoteCore {
  return stripInternal(item) as unknown as QuoteCore;
}

export function summarize(q: QuoteCore): QuoteSummary {
  const { items, ...rest } = q;
  return { ...(rest as Omit<QuoteCore, 'items'>), items_count: items?.length ?? 0 };
}

export const QuotesRepository = {
  /**
   * Número sequencial automático por ano, sem repetição: avança o contador e, por segurança
   * (backup restaurado, contador desatualizado), nunca devolve um número já usado por outro orçamento.
   */
  async nextNumber(companyId: string, year: number): Promise<string> {
    const prefix = `ORC-${year}-`;
    const used = new Set((await this.listRange(companyId)).map((q) => q.quote_number));
    const key = { PK: companyPK(companyId), SK: SK.counter(year) };
    for (let guard = 0; guard < 10_000; guard++) {
      const res = await updateItem({ key, update: 'ADD seq :one SET #t = :t', names: { '#t': '_type' }, values: { ':one': 1, ':t': 'COUNTER' } });
      const number = `${prefix}${String(res?.seq ?? 1).padStart(3, '0')}`;
      if (!used.has(number)) return number;
    }
    throw new Error('Não foi possível gerar um número de orçamento livre.');
  },

  /** Garante que o contador esteja ao menos em `min` (usado na migração). */
  async ensureCounterAtLeast(companyId: string, year: number, min: number): Promise<void> {
    await updateItem({
      key: { PK: companyPK(companyId), SK: SK.counter(year) },
      update: 'SET seq = :min, #t = :t',
      condition: 'attribute_not_exists(seq) OR seq < :min',
      names: { '#t': '_type' },
      values: { ':min': min, ':t': 'COUNTER' }
    }).catch((e) => {
      if ((e as { name?: string }).name !== 'ConditionalCheckFailedException') throw e;
    });
  },

  async getCore(companyId: string, id: string): Promise<QuoteCore | undefined> {
    const item = await getItem({ PK: quotePK(companyId, id), SK: SK.quoteMeta }, true);
    return item ? toCore(item) : undefined;
  },

  /** Lê o agregado inteiro (cabeçalho, pagamentos, instalações, histórico) com uma única Query. */
  async getAggregate(companyId: string, id: string): Promise<QuoteAggregate | undefined> {
    const items = await queryAll<Item>({ pk: quotePK(companyId, id), consistent: true });
    const meta = items.find((i) => i.SK === SK.quoteMeta);
    if (!meta) return undefined;
    return {
      quote: toCore(meta),
      payments: items.filter((i) => i.SK.startsWith(SK_PREFIX.payment)).map((i) => stripInternal(i) as unknown as PaymentRecord).sort((a, b) => a.due_date.localeCompare(b.due_date)),
      installations: items.filter((i) => i.SK.startsWith(SK_PREFIX.installation)).map((i) => stripInternal(i) as unknown as InstallationRecord),
      history: items
        .filter((i) => i.SK.startsWith(SK_PREFIX.history))
        .map((i) => stripInternal(i) as unknown as QuoteHistoryEntry)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    };
  },

  async requireAggregate(companyId: string, id: string): Promise<QuoteAggregate> {
    const agg = await this.getAggregate(companyId, id);
    if (!agg) throw notFound('Orçamento não encontrado.');
    return agg;
  },

  /**
   * Listagem paginada, do mais recente para o mais antigo.
   * Índice escolhido conforme o filtro mais seletivo: cliente (GSI3) > status (GSI2) > data (GSI1).
   */
  async list(companyId: string, f: QuoteFilters = {}): Promise<Page<QuoteSummary>> {
    let index: 'GSI1' | 'GSI2' | 'GSI3';
    let pk: string;
    let skPrefix = '';
    if (f.customer_id) {
      index = 'GSI3';
      pk = `C#${companyId}#CUST#${f.customer_id}`;
      skPrefix = 'Q#';
    } else if (f.status) {
      index = 'GSI2';
      pk = `C#${companyId}#QSTATUS#${f.status}`;
    } else {
      index = 'GSI1';
      pk = `C#${companyId}#QUOTES`;
    }

    const from = `${skPrefix}${f.startDate ?? '0000-00-00'}`;
    const to = `${skPrefix}${f.endDate ?? '9999-12-31'}#~`;

    const clauses: string[] = [];
    const names: Record<string, string> = {};
    const values: Item = {};
    if (f.customer_id && f.status) {
      clauses.push('#status = :status');
      names['#status'] = 'status';
      values[':status'] = f.status;
    }
    if (f.minValue !== undefined) {
      clauses.push('final_total >= :min');
      values[':min'] = f.minValue;
    }
    if (f.maxValue !== undefined) {
      clauses.push('final_total <= :max');
      values[':max'] = f.maxValue;
    }
    if (f.query) {
      clauses.push('contains(#search, :q)');
      names['#search'] = 'search';
      values[':q'] = normalizeSearch(f.query.trim());
    }

    const page = await queryPage<Item>({
      index,
      pk,
      sk: { between: [from, to] },
      forward: false,
      limit: f.limit,
      cursor: f.cursor,
      filter: clauses.length ? { expression: clauses.join(' AND '), names, values } : undefined
    });
    return { items: page.items.map((i) => summarize(toCore(i))), next_cursor: page.next_cursor };
  },

  /** Todos os orçamentos num intervalo de emissão, com itens (dashboard e relatórios). */
  async listRange(companyId: string, from?: string, to?: string): Promise<QuoteCore[]> {
    const items = await queryAll<Item>({
      index: 'GSI1',
      pk: `C#${companyId}#QUOTES`,
      sk: { between: [from ?? '0000-00-00', `${to ?? '9999-12-31'}#~`] },
      forward: false
    });
    return items.map(toCore);
  },

  async countByCustomer(companyId: string, customerId: string): Promise<number> {
    const page = await queryPage<Item>({ index: 'GSI3', pk: `C#${companyId}#CUST#${customerId}`, sk: { beginsWith: 'Q#' }, limit: 1 });
    return page.items.length;
  },

  /** Operação transacional de gravação do cabeçalho com controle de concorrência otimista. */
  putMetaOp(q: QuoteCore, expectedVersion?: number): TxOp {
    const item = quoteMetaItem(q);
    if (expectedVersion === undefined) return tx.putNew(item);
    return tx.put(item, { condition: '#v = :expected', names: { '#v': 'version' }, values: { ':expected': expectedVersion } });
  },

  historyOp(companyId: string, entry: Omit<QuoteHistoryEntry, 'id' | 'created_at'>): TxOp {
    const now = nowIso();
    const id = newId('his');
    return tx.putNew({
      PK: quotePK(companyId, entry.quote_id),
      SK: SK.history(now, id),
      _type: 'QUOTE_HISTORY',
      ...entry,
      id,
      created_at: now
    });
  },

  /** Exclui o agregado (cabeçalho, pagamentos, instalações e histórico). */
  async deleteAggregate(companyId: string, id: string): Promise<void> {
    const items = await queryAll<Item>({ pk: quotePK(companyId, id), consistent: true });
    await batchDelete(items.map((i) => ({ PK: i.PK, SK: i.SK })));
  }
};

export type { QuotePayment, Installation };
