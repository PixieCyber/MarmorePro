import { getLogoStorage, parseImageDataUrl, presentCompany } from './logoStorage.js';
import { badRequest, conflict, notFound } from '../core/errors.js';
import { newId, nowIso, transactWrite, tx } from '../database/ops.js';
import type { AuthContext } from '../middleware/auth.js';
import { AuditLogsRepository, auditTxOp } from '../repositories/auditRepository.js';
import { CustomersRepository, FinishesRepository, MaterialsRepository, OffcutsRepository, ServicesRepository } from '../repositories/catalogRepositories.js';
import { CompaniesRepository, SettingsRepository } from '../repositories/companyRepositories.js';
import { InstallationsRepository, type InstallationRecord } from '../repositories/installationsRepository.js';
import { CuttingPlansRepository } from '../repositories/cuttingPlansRepository.js';
import { PaymentsRepository, type PaymentRecord } from '../repositories/paymentsRepository.js';
import { QuotesRepository } from '../repositories/quotesRepository.js';
import type { Company, CompanySettings, CuttingPlan, Customer, Offcut, InstallationStatus, PaymentStatus } from '../types/index.js';
import { fromCents, toCents } from './money.js';
import { todayIso } from './paymentSchedule.js';
import { paymentItem } from '../repositories/paymentsRepository.js';

const audit = (auth: AuthContext, action: string, entity: string, entityId: string, extra: { old_data?: unknown; new_data?: unknown } = {}) =>
  AuditLogsRepository.log({ company_id: auth.companyId, user_id: auth.userId, user_name: auth.name, action, entity, entity_id: entityId, ...extra });

// ------------------------------------------------------------------ clientes
export const CustomerService = {
  list: (auth: AuthContext, o: { query?: string; city?: string; active?: boolean; limit?: number; cursor?: string }) =>
    CustomersRepository.list(auth.companyId, { query: o.query, active: o.active, limit: o.limit, cursor: o.cursor, equals: undefined }).then(async (page) => {
      if (!o.city) return page;
      const city = o.city.toLowerCase();
      return { ...page, items: page.items.filter((c) => (c.city || '').toLowerCase().includes(city)) };
    }),

  async get(auth: AuthContext, id: string) {
    const customer = await CustomersRepository.require(auth.companyId, id);
    const quotes = await queryAllQuotesOfCustomer(auth.companyId, id);
    const approved = quotes.filter((q) => q.status === 'APROVADO' || q.status === 'CONCLUIDO');
    const sum = (list: { final_total: number }[]) => fromCents(list.reduce((a, q) => a + toCents(q.final_total), 0));
    return {
      ...customer,
      quotes,
      stats: {
        total_quotes_count: quotes.length,
        approved_quotes_count: approved.length,
        total_quoted: sum(quotes),
        total_approved: sum(approved)
      }
    };
  },

  async create(auth: AuthContext, data: Omit<Customer, 'id' | 'company_id' | 'created_at' | 'updated_at'>) {
    const created = await CustomersRepository.create(auth.companyId, data);
    await audit(auth, 'CRIACAO', 'customers', created.id, { new_data: { name: created.name } });
    return created;
  },

  async update(auth: AuthContext, id: string, patch: Partial<Customer>) {
    const old = await CustomersRepository.require(auth.companyId, id);
    const updated = await CustomersRepository.update(auth.companyId, id, patch);
    await audit(auth, 'EDICAO', 'customers', id, { old_data: { name: old.name, active: old.active }, new_data: { name: updated.name, active: updated.active } });
    return updated;
  },

  async remove(auth: AuthContext, id: string) {
    const old = await CustomersRepository.require(auth.companyId, id);
    if (await QuotesRepository.countByCustomer(auth.companyId, id)) {
      throw conflict('Este cliente possui orçamentos e não pode ser excluído. Desative o cadastro em vez de excluir.');
    }
    await CustomersRepository.remove(auth.companyId, id);
    await audit(auth, 'EXCLUSAO', 'customers', id, { old_data: { name: old.name } });
  }
};

async function queryAllQuotesOfCustomer(companyId: string, customerId: string) {
  const all = [] as Awaited<ReturnType<typeof QuotesRepository.list>>['items'];
  let cursor: string | null | undefined;
  do {
    const page = await QuotesRepository.list(companyId, { customer_id: customerId, limit: 200, cursor });
    all.push(...page.items);
    cursor = page.next_cursor;
  } while (cursor && all.length < 2000);
  return all;
}

// ------------------------------------------------------------------ catálogos
type CatalogKind = 'materials' | 'finishes' | 'services';
const repos = { materials: MaterialsRepository, finishes: FinishesRepository, services: ServicesRepository } as const;
const labels = { materials: ['CRIACAO', 'materials'], finishes: ['CRIACAO', 'finishes'], services: ['CRIACAO', 'services'] } as const;

export const CatalogService = {
  list(auth: AuthContext, kind: CatalogKind, o: { active?: boolean; query?: string; limit?: number; cursor?: string }) {
    return (repos[kind] as typeof MaterialsRepository).list(auth.companyId, o);
  },

  async create(auth: AuthContext, kind: CatalogKind, data: Record<string, unknown>) {
    const defaults = { active: true, ...(kind !== 'materials' ? { unit: defaultUnit(data.pricing_type as string) } : {}) };
    const created = await (repos[kind] as typeof MaterialsRepository).create(auth.companyId, { ...defaults, ...data } as never);
    await audit(auth, labels[kind][0], labels[kind][1], created.id, { new_data: { name: created.name } });
    return created;
  },

  async update(auth: AuthContext, kind: CatalogKind, id: string, patch: Record<string, unknown>) {
    const repo = repos[kind] as typeof MaterialsRepository;
    const old = await repo.require(auth.companyId, id);
    const updated = await repo.update(auth.companyId, id, patch as never);
    const priceKey = kind === 'materials' ? 'price_per_m2' : 'price';
    await audit(auth, 'EDICAO', kind, id, {
      old_data: { name: old.name, [priceKey]: (old as any)[priceKey], active: old.active },
      new_data: { name: updated.name, [priceKey]: (updated as any)[priceKey], active: updated.active }
    });
    return updated;
  },

  async remove(auth: AuthContext, kind: CatalogKind, id: string) {
    const repo = repos[kind] as typeof MaterialsRepository;
    const old = await repo.require(auth.companyId, id);
    await repo.remove(auth.companyId, id);
    await audit(auth, 'EXCLUSAO', kind, id, { old_data: { name: old.name } });
  }
};

function defaultUnit(pricingType?: string): string {
  switch (pricingType) {
    case 'POR_METRO': return 'm';
    case 'POR_M2': return 'm²';
    default: return 'un';
  }
}

// ------------------------------------------------------------------ financeiro
export type PaymentView = PaymentRecord & { display_status: PaymentStatus };

const withDisplay = (p: PaymentRecord, today = todayIso()): PaymentView => ({
  ...p,
  quote_number: p.quote_number || 'N/A',
  customer_name: p.customer_name || 'Cliente Geral',
  display_status: (p.status === 'PENDENTE' || p.status === 'PARCIAL') && p.due_date < today ? 'ATRASADO' : p.status
});

export const FinanceService = {
  /**
   * Visão financeira. Para não ler o histórico inteiro, os totais usam:
   *  - TODAS as parcelas em aberto (índice por status; só o que ainda precisa ser cobrado) e
   *  - as parcelas pagas apenas dentro da janela de `months` meses (índice por status + vencimento).
   */
  async overview(auth: AuthContext, o: { status?: PaymentStatus; from?: string; to?: string; limit?: number; cursor?: string; months?: number }) {
    const co = auth.companyId;
    const today = todayIso();
    const months = Math.min(Math.max(o.months ?? 12, 1), 60);
    const [y, m] = today.split('-').map(Number);
    const startDate = new Date(Date.UTC(y, m - 1 - (months - 1), 1));
    const windowStart = startDate.toISOString().slice(0, 10);

    const [open, paid] = await Promise.all([
      PaymentsRepository.listOpen(co),
      PaymentsRepository.list(co, { status: 'PAGO', from: windowStart }).then(async (first) => {
        const items = [...first.items];
        let cursor = first.next_cursor;
        let guard = 0;
        while (cursor && guard++ < 50) {
          const next = await PaymentsRepository.list(co, { status: 'PAGO', from: windowStart, cursor, limit: 200 });
          items.push(...next.items);
          cursor = next.next_cursor;
        }
        return items;
      })
    ]);
    const sum = (list: { amount: number }[]) => fromCents(list.reduce((a, p) => a + toCents(p.amount), 0));
    const received = paid;
    const overdue = open.filter((p) => p.due_date < today);

    const monthly = new Map<string, { month: string; expected: number; received: number }>();
    const bucket = (mo: string) => monthly.get(mo) ?? monthly.set(mo, { month: mo, expected: 0, received: 0 }).get(mo)!;
    for (const p of [...open, ...paid]) {
      if (p.due_date >= windowStart) bucket(p.due_date.slice(0, 7)).expected += toCents(p.amount);
    }
    for (const p of paid) bucket((p.paid_date || p.due_date).slice(0, 7)).received += toCents(p.amount);

    // `status=ATRASADO` é derivado (vencido e em aberto); demais status vêm do índice por status.
    let page;
    if (o.status === 'ATRASADO') {
      const items = overdue.map((i) => withDisplay(i, today)).filter((p) => (!o.from || p.due_date >= o.from) && (!o.to || p.due_date <= o.to));
      page = { items, next_cursor: null as string | null };
    } else {
      const p = await PaymentsRepository.list(co, { status: o.status, from: o.from, to: o.to, limit: o.limit, cursor: o.cursor });
      page = { items: p.items.map((i) => withDisplay(i, today)), next_cursor: p.next_cursor };
    }

    return {
      summary: {
        total_received: sum(received),
        total_pending: sum(open),
        total_overdue: sum(overdue),
        count_received: received.length,
        count_pending: open.length,
        count_overdue: overdue.length
      },
      monthly: [...monthly.values()]
        .sort((a, b) => a.month.localeCompare(b.month))
        .map((row) => ({ month: row.month, expected: fromCents(row.expected), received: fromCents(row.received) })),
      window_start: windowStart,
      payments: page.items,
      next_cursor: page.next_cursor
    };
  },

  async updateStatus(auth: AuthContext, id: string, status: PaymentStatus, paidDate?: string | null) {
    const payment = await PaymentsRepository.findById(auth.companyId, id);
    if (!payment) throw notFound('Pagamento não encontrado.');
    const now = nowIso();
    const updated: PaymentRecord = {
      ...payment,
      status,
      paid_date: status === 'PAGO' ? paidDate || todayIso() : null,
      updated_at: now
    };
    await transactWrite([
      tx.put(paymentItem(auth.companyId, updated), { condition: 'attribute_exists(PK)' }),
      QuotesRepository.historyOp(auth.companyId, {
        quote_id: payment.quote_id, action: 'PAGAMENTO', user_id: auth.userId, user_name: auth.name,
        summary: `Parcela "${payment.description}" (R$ ${payment.amount.toFixed(2)}): ${payment.status} → ${status}`,
        old_data: { status: payment.status }, new_data: { status, paid_date: updated.paid_date }
      }),
      auditTxOp({
        company_id: auth.companyId, user_id: auth.userId, user_name: auth.name, action: 'STATUS_PAGAMENTO', entity: 'payments', entity_id: id,
        old_data: { status: payment.status, amount: payment.amount }, new_data: { status, paid_date: updated.paid_date, quote_id: payment.quote_id }
      })
    ]);
    return withDisplay(updated);
  }
};


// ------------------------------------------------------------------ instalações
export const InstallationService = {
  list: (auth: AuthContext, o: { status?: InstallationStatus; from?: string; to?: string; limit?: number; cursor?: string }) =>
    InstallationsRepository.list(auth.companyId, o),

  async create(auth: AuthContext, d: { quote_id: string; scheduled_date: string; scheduled_time?: string; address?: string; responsible_team?: string; status?: InstallationStatus; notes?: string }) {
    const quote = await QuotesRepository.getCore(auth.companyId, d.quote_id);
    if (!quote) throw notFound('Orçamento não encontrado.');
    const now = nowIso();
    const inst: InstallationRecord = {
      id: newId('inst'),
      company_id: auth.companyId,
      quote_id: quote.id,
      quote_number: quote.quote_number,
      customer_name: quote.customer?.name,
      scheduled_date: d.scheduled_date,
      scheduled_time: d.scheduled_time || '09:00',
      address: d.address || [quote.customer?.address, quote.customer?.number].filter(Boolean).join(', '),
      responsible_team: d.responsible_team || 'Equipe de Montagem',
      status: d.status || 'AGENDADA',
      notes: d.notes || '',
      created_at: now
    };
    await transactWrite([
      InstallationsRepository.putOp(auth.companyId, inst),
      QuotesRepository.putMetaOp({ ...quote, installation_included: true, version: (quote.version ?? 0) + 1, updated_at: now }, quote.version ?? 0),
      auditTxOp({ company_id: auth.companyId, user_id: auth.userId, user_name: auth.name, action: 'INSTALACAO_AGENDADA', entity: 'installations', entity_id: inst.id, new_data: { quote_id: quote.id, scheduled_date: inst.scheduled_date } })
    ]);
    return inst;
  },

  async update(auth: AuthContext, id: string, patch: Partial<InstallationRecord>) {
    const existing = await InstallationsRepository.findById(auth.companyId, id);
    if (!existing) throw notFound('Instalação não encontrada.');
    const updated: InstallationRecord = { ...existing, ...patch, id, quote_id: existing.quote_id, company_id: auth.companyId };
    await InstallationsRepository.put(auth.companyId, updated);
    await audit(auth, 'INSTALACAO_ALTERADA', 'installations', id, {
      old_data: { status: existing.status, scheduled_date: existing.scheduled_date },
      new_data: { status: updated.status, scheduled_date: updated.scheduled_date }
    });
    return updated;
  }
};

// ------------------------------------------------------------------ plano de corte
export const CuttingPlanService = {
  async get(auth: AuthContext, quoteId: string): Promise<CuttingPlan | null> {
    const quote = await QuotesRepository.getCore(auth.companyId, quoteId);
    if (!quote) throw notFound('Orçamento não encontrado.');
    return (await CuttingPlansRepository.get(auth.companyId, quoteId)) ?? null;
  },

  async save(auth: AuthContext, quoteId: string, d: Pick<CuttingPlan, 'config' | 'pieces' | 'sheet_count' | 'utilization'>): Promise<CuttingPlan> {
    const quote = await QuotesRepository.getCore(auth.companyId, quoteId);
    if (!quote) throw notFound('Orçamento não encontrado.');
    const existing = await CuttingPlansRepository.get(auth.companyId, quoteId);
    const now = nowIso();
    const plan: CuttingPlan = {
      ...d,
      quote_id: quote.id,
      quote_number: quote.quote_number,
      customer_id: quote.customer_id,
      customer_name: quote.customer?.name,
      created_at: existing?.created_at ?? now,
      updated_at: now
    };
    await CuttingPlansRepository.put(auth.companyId, plan);
    await audit(auth, existing ? 'PLANO_CORTE_ALTERADO' : 'PLANO_CORTE_CRIADO', 'cutting_plans', quote.id, {
      new_data: { quote_number: quote.quote_number, sheet_count: d.sheet_count }
    });
    return plan;
  },

  async remove(auth: AuthContext, quoteId: string): Promise<void> {
    const existing = await CuttingPlansRepository.get(auth.companyId, quoteId);
    if (!existing) throw notFound('Este orçamento não tem plano de corte salvo.');
    await CuttingPlansRepository.remove(auth.companyId, quoteId);
    await audit(auth, 'PLANO_CORTE_EXCLUIDO', 'cutting_plans', quoteId, { old_data: { quote_number: existing.quote_number } });
  },

  list: (auth: AuthContext, o: { limit?: number; cursor?: string }) => CuttingPlansRepository.list(auth.companyId, o)
};

// ------------------------------------------------------------------ estoque de sobras
export const OffcutService = {
  list: (auth: AuthContext, o: { query?: string; limit?: number; cursor?: string }) => OffcutsRepository.list(auth.companyId, o),

  async create(auth: AuthContext, data: Omit<Offcut, 'id' | 'company_id' | 'created_at' | 'updated_at'>) {
    const created = await OffcutsRepository.create(auth.companyId, data);
    await audit(auth, 'CRIACAO', 'offcuts', created.id, { new_data: { label: created.label, qty: created.qty } });
    return created;
  },

  async update(auth: AuthContext, id: string, patch: Partial<Offcut>) {
    const old = await OffcutsRepository.require(auth.companyId, id);
    const updated = await OffcutsRepository.update(auth.companyId, id, patch);
    await audit(auth, 'EDICAO', 'offcuts', id, { old_data: { label: old.label, qty: old.qty }, new_data: { label: updated.label, qty: updated.qty } });
    return updated;
  },

  async remove(auth: AuthContext, id: string) {
    const old = await OffcutsRepository.require(auth.companyId, id);
    await OffcutsRepository.remove(auth.companyId, id);
    await audit(auth, 'EXCLUSAO', 'offcuts', id, { old_data: { label: old.label } });
  },

  /** Dá baixa: tira `qty` de cada sobra usada em um plano de corte. Nunca deixa a quantidade negativa. */
  async consume(auth: AuthContext, items: { id: string; qty: number }[]) {
    const out: Offcut[] = [];
    for (const it of items) {
      const old = await OffcutsRepository.require(auth.companyId, it.id);
      const updated = await OffcutsRepository.update(auth.companyId, it.id, { qty: Math.max(0, old.qty - it.qty) });
      await audit(auth, 'BAIXA_ESTOQUE', 'offcuts', it.id, { old_data: { qty: old.qty }, new_data: { qty: updated.qty } });
      out.push(updated);
    }
    return out;
  }
};

// ------------------------------------------------------------------ configurações
export const SettingsService = {
  async get(auth: AuthContext) {
    const [company, settings] = await Promise.all([CompaniesRepository.get(auth.companyId), SettingsRepository.get(auth.companyId)]);
    return { company: presentCompany(company), settings };
  },

  async update(auth: AuthContext, input: { company?: Partial<Company>; settings?: Partial<CompanySettings> }) {
    const before = await this.get(auth);
    // Se o navegador devolve a URL do logotipo do S3 sem mudar, não há o que gravar.
    const patch = input.company ? { ...input.company } : undefined;
    if (patch?.logo?.startsWith('/api/')) delete patch.logo;
    // O logotipo em data-URL só vai inline quando não há S3; com S3 ele é enviado ao bucket.
    if (patch?.logo && patch.logo.startsWith('data:')) {
      await this.setLogo(auth, patch.logo);
      delete patch.logo;
    }
    const raw = patch && Object.keys(patch).length ? await CompaniesRepository.update(auth.companyId, patch) : undefined;
    const company = raw ? presentCompany(raw) : (await this.get(auth)).company;
    const settings = input.settings ? await SettingsRepository.update(auth.companyId, input.settings) : before.settings;
    await audit(auth, 'CONFIGURACOES_ALTERADAS', 'settings', auth.companyId, {
      old_data: { company: { ...before.company, logo: undefined }, settings: before.settings },
      new_data: { company: company ? { ...company, logo: input.company?.logo !== undefined ? '[atualizado]' : undefined } : undefined, settings }
    });
    return { company, settings };
  },

  /** Salva o logotipo: no S3 (se configurado) ou inline no item da empresa. */
  async setLogo(auth: AuthContext, dataUrl: string) {
    const img = parseImageDataUrl(dataUrl);
    if (!img) throw badRequest('Logotipo inválido: use PNG, JPG ou WEBP de até 300 KB.');
    const current = await CompaniesRepository.get(auth.companyId);
    const storage = getLogoStorage();
    let patch: Partial<Company>;
    if (storage) {
      const key = `logos/${auth.companyId}/${Date.now()}.${img.contentType === 'image/png' ? 'png' : img.contentType === 'image/webp' ? 'webp' : 'jpg'}`;
      await storage.put(key, img.data, img.contentType);
      patch = { logo_key: key, logo: '' };
    } else {
      patch = { logo: dataUrl, logo_key: '' };
    }
    const updated = await CompaniesRepository.update(auth.companyId, patch);
    if (storage && current?.logo_key) await storage.remove(current.logo_key).catch(() => undefined); // best effort
    await audit(auth, 'LOGOTIPO_ALTERADO', 'settings', auth.companyId, { new_data: { storage: storage ? 's3' : 'inline' } });
    return { company: presentCompany(updated) };
  },

  async removeLogo(auth: AuthContext) {
    const current = await CompaniesRepository.get(auth.companyId);
    const storage = getLogoStorage();
    if (storage && current?.logo_key) await storage.remove(current.logo_key).catch(() => undefined);
    const updated = await CompaniesRepository.update(auth.companyId, { logo: '', logo_key: '' });
    await audit(auth, 'LOGOTIPO_REMOVIDO', 'settings', auth.companyId, {});
    return { company: presentCompany(updated) };
  },

  /** Bytes do logotipo para o navegador (GET /settings/logo). */
  async readLogo(auth: AuthContext): Promise<{ data: Buffer; contentType: string }> {
    const company = await CompaniesRepository.get(auth.companyId);
    if (company?.logo_key) {
      const found = await getLogoStorage()?.get(company.logo_key);
      if (found) return found;
    } else if (company?.logo) {
      const img = parseImageDataUrl(company.logo);
      if (img) return img;
    }
    throw notFound('A empresa não tem logotipo.');
  }
};
