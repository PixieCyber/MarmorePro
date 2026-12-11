import { presentCompany } from './logoStorage.js';
import { badRequest, conflict } from '../core/errors.js';
import { newId, nowIso, transactWrite, TxOp } from '../database/ops.js';
import type { AuthContext } from '../middleware/auth.js';
import { AuditLogsRepository, auditTxOp } from '../repositories/auditRepository.js';
import { CustomersRepository } from '../repositories/catalogRepositories.js';
import { CompaniesRepository, SettingsRepository } from '../repositories/companyRepositories.js';
import { InstallationsRepository, type InstallationRecord } from '../repositories/installationsRepository.js';
import { PaymentsRepository, type PaymentRecord } from '../repositories/paymentsRepository.js';
import { QuotesRepository, type QuoteAggregate, type QuoteCore, type QuoteFilters } from '../repositories/quotesRepository.js';
import type { CompanySettings, Customer, Quote, QuoteItem, QuoteStatus } from '../types/index.js';
import { loadCatalogs, resolveItems, type RawItemInput } from './catalogLookup.js';
import { addDays, buildSchedule, defaultSchedule, reconcileSchedule, todayIso, type PaymentInput } from './paymentSchedule.js';
import { calculateFullQuote, type QuoteCalculationParams } from './quoteCalculator.js';

export interface PricingInput {
  pricing_method?: 'MARGIN' | 'MARKUP' | 'MANUAL';
  profit_margin?: number;
  markup_factor?: number;
  freight_mode?: 'FIXO' | 'POR_KM' | 'MANUAL';
  freight_cost?: number;
  freight_distance_km?: number;
  freight_rate_per_km?: number;
  freight_distribution?: 'GLOBAL' | 'PECA';
  labor_cost_global?: number;
  other_cost_global?: number;
}

export interface QuoteInput extends PricingInput {
  customer_id: string;
  issue_date?: string;
  expiration_date?: string;
  delivery_deadline?: string;
  payment_terms?: string;
  items: RawItemInput[];
  installation_included?: boolean;
  installation_details?: { scheduled_date?: string; scheduled_time?: string; address?: string; responsible_team?: string; notes?: string };
  payments?: PaymentInput[];
  notes?: string;
}

export type QuoteView = Quote & { company?: unknown; history?: QuoteAggregate['history'] };

type EffectiveSettings = Pick<
  CompanySettings,
  'pricing_method' | 'default_profit_margin' | 'default_markup' | 'default_freight_type' | 'default_freight_value' | 'default_delivery_days' | 'default_validity_days' | 'default_payment_terms'
>;

const FALLBACK_SETTINGS: EffectiveSettings = {
  pricing_method: 'MARGIN',
  default_profit_margin: 35,
  default_markup: 1.5,
  default_freight_type: 'FIXO',
  default_freight_value: 0,
  default_delivery_days: 'Até 10 dias úteis',
  default_validity_days: 15,
  default_payment_terms: 'Sinal de 50% e restante na entrega'
};

async function settingsFor(companyId: string): Promise<EffectiveSettings> {
  const stored = await SettingsRepository.get(companyId);
  return { ...FALLBACK_SETTINGS, ...(stored || {}) };
}

function resolvePricing(input: PricingInput, s: EffectiveSettings, base?: QuoteCore) {
  return {
    pricing_method: input.pricing_method ?? base?.pricing_method ?? s.pricing_method,
    profit_margin: input.profit_margin ?? base?.profit_margin ?? s.default_profit_margin,
    markup_factor: input.markup_factor ?? base?.markup_factor ?? s.default_markup,
    freight_mode: input.freight_mode ?? base?.freight_mode ?? s.default_freight_type,
    // O valor padrão de frete só se aplica na criação – numa edição, ausência = manter o atual.
    freight_cost: input.freight_cost ?? (base ? base.freight_cost : s.default_freight_value),
    freight_distance_km: input.freight_distance_km ?? base?.freight_distance_km ?? 0,
    freight_rate_per_km: input.freight_rate_per_km ?? base?.freight_rate_per_km ?? 0,
    freight_distribution: input.freight_distribution ?? base?.freight_distribution ?? ('GLOBAL' as const),
    labor_cost_global: input.labor_cost_global ?? base?.labor_cost_global ?? 0,
    other_cost_global: input.other_cost_global ?? base?.other_cost_global ?? 0
  } satisfies Omit<QuoteCalculationParams, 'items'>;
}

function toView(agg: QuoteAggregate, customer?: Customer, company?: unknown): QuoteView {
  const installation = agg.installations.find((i) => i.status !== 'CANCELADA') || agg.installations[0] || null;
  return {
    ...agg.quote,
    customer: customer ?? agg.quote.customer,
    payments: agg.payments,
    installation,
    history: agg.history,
    ...(company ? { company } : {})
  } as QuoteView;
}

const historyLine = (action: string, q: Pick<QuoteCore, 'quote_number' | 'final_total'>) => `${action} ${q.quote_number} (R$ ${q.final_total.toFixed(2)})`;

function stampItems(items: ReturnType<typeof calculateFullQuote>['items'], quoteId: string, now: string): QuoteItem[] {
  return items.map((it) => ({
    ...(it as Record<string, any>),
    id: (it as any).id || newId('qi'),
    quote_id: quoteId,
    material_id: (it as any).material_id,
    created_at: now,
    updated_at: now
  })) as unknown as QuoteItem[];
}

export const QuoteService = {
  /** Pré-visualização de valores (sem gravar nada). */
  async preview(auth: AuthContext, input: Partial<QuoteInput> & { items: RawItemInput[] }) {
    const [lookup, settings] = await Promise.all([loadCatalogs(auth.companyId), settingsFor(auth.companyId)]);
    const items = resolveItems(input.items, lookup, { requireMaterial: false });
    return calculateFullQuote({ items, ...resolvePricing(input, settings) });
  },

  async list(auth: AuthContext, filters: QuoteFilters) {
    return QuotesRepository.list(auth.companyId, filters);
  },

  async get(auth: AuthContext, id: string): Promise<QuoteView> {
    const agg = await QuotesRepository.requireAggregate(auth.companyId, id);
    const [customer, company] = await Promise.all([
      CustomersRepository.get(auth.companyId, agg.quote.customer_id),
      CompaniesRepository.get(auth.companyId)
    ]);
    return toView(agg, customer, presentCompany(company));
  },

  async create(auth: AuthContext, input: QuoteInput): Promise<QuoteView> {
    const co = auth.companyId;
    const [customer, lookup, settings] = await Promise.all([
      CustomersRepository.require(co, input.customer_id).catch(() => {
        throw badRequest('Cliente selecionado não foi encontrado.');
      }),
      loadCatalogs(co),
      settingsFor(co)
    ]);
    if (!customer.active) throw badRequest('O cliente selecionado está inativo.');

    const pricing = resolvePricing(input, settings);
    const resolved = resolveItems(input.items, lookup, { requireMaterial: true });
    const calc = calculateFullQuote({ items: resolved, ...pricing });

    const today = todayIso();
    const issueDate = input.issue_date || today;
    const expiration = input.expiration_date || addDays(issueDate, settings.default_validity_days);
    if (expiration < issueDate) throw badRequest('A validade não pode ser anterior à data de emissão.');

    const quoteNumber = await QuotesRepository.nextNumber(co, Number(issueDate.slice(0, 4)));
    const quoteId = newId('q');
    const now = nowIso();

    const core: QuoteCore = {
      id: quoteId,
      company_id: co,
      customer_id: customer.id,
      customer,
      quote_number: quoteNumber,
      status: 'RASCUNHO',
      issue_date: issueDate,
      expiration_date: expiration,
      delivery_deadline: input.delivery_deadline || settings.default_delivery_days,
      payment_terms: input.payment_terms || settings.default_payment_terms,
      pricing_method: pricing.pricing_method,
      profit_margin: pricing.profit_margin,
      markup_factor: pricing.markup_factor,
      subtotal: calc.final_total,
      material_cost: calc.material_cost,
      finishing_cost: calc.finishing_cost,
      service_cost: calc.service_cost,
      labor_cost: calc.labor_cost,
      freight_mode: pricing.freight_mode,
      freight_cost: calc.freight_cost,
      freight_distance_km: pricing.freight_distance_km,
      freight_rate_per_km: pricing.freight_rate_per_km,
      freight_distribution: pricing.freight_distribution,
      other_cost: calc.other_cost,
      total_cost: calc.total_cost,
      profit_amount: calc.profit_amount,
      final_total: calc.final_total,
      installation_included: Boolean(input.installation_included),
      notes: input.notes || '',
      created_by: auth.userId,
      created_by_name: auth.name,
      items: stampItems(calc.items, quoteId, now),
      version: 1,
      created_at: now,
      updated_at: now,
      labor_cost_global: calc.labor_cost_global,
      other_cost_global: calc.other_cost_global
    };

    const schedule = input.payments?.length ? buildSchedule(calc.final_total, input.payments) : defaultSchedule(calc.final_total, issueDate);
    const payments: PaymentRecord[] = schedule.map((p) => ({
      id: newId('pay'), company_id: co, quote_id: quoteId, quote_number: quoteNumber, customer_name: customer.name,
      description: p.description, percentage: p.percentage, amount: p.amount, due_date: p.due_date,
      paid_date: null, status: 'PENDENTE', created_at: now, updated_at: now
    }));

    const ops: TxOp[] = [
      QuotesRepository.putMetaOp(core),
      ...payments.map((p) => PaymentsRepository.putOp(co, p)),
      QuotesRepository.historyOp(co, { quote_id: quoteId, action: 'CRIACAO', user_id: auth.userId, user_name: auth.name, summary: historyLine('Orçamento criado', core), new_data: { status: 'RASCUNHO', final_total: core.final_total } }),
      auditTxOp({ company_id: co, user_id: auth.userId, user_name: auth.name, action: 'CRIACAO_ORCAMENTO', entity: 'quotes', entity_id: quoteId, new_data: { quote_number: quoteNumber, final_total: core.final_total } })
    ];

    let installation: InstallationRecord | null = null;
    if (input.installation_included) {
      installation = this.buildInstallation(co, core, customer, input.installation_details, now);
      ops.push(InstallationsRepository.putOp(co, installation));
    }

    await transactWrite(ops);
    return toView({ quote: core, payments, installations: installation ? [installation] : [], history: [] }, customer);
  },

  buildInstallation(co: string, q: Pick<QuoteCore, 'id' | 'quote_number'>, customer: Customer, d: QuoteInput['installation_details'], now: string): InstallationRecord {
    return {
      id: newId('inst'),
      company_id: co,
      quote_id: q.id,
      quote_number: q.quote_number,
      customer_name: customer.name,
      scheduled_date: d?.scheduled_date || addDays(todayIso(), 10),
      scheduled_time: d?.scheduled_time || '09:00',
      address: d?.address || [customer.address, customer.number].filter(Boolean).join(', ') + (customer.city ? ` - ${customer.city}/${customer.state || ''}` : ''),
      responsible_team: d?.responsible_team || 'Equipe Padrão',
      status: 'AGENDADA',
      notes: d?.notes || '',
      created_at: now
    };
  },

  async update(auth: AuthContext, id: string, input: Partial<QuoteInput> & { version?: number }): Promise<QuoteView> {
    const co = auth.companyId;
    const agg = await QuotesRepository.requireAggregate(co, id);
    const existing = agg.quote;

    const currentVersion = existing.version ?? 0;
    if (input.version !== undefined && input.version !== currentVersion) {
      throw conflict('Este orçamento foi alterado por outra pessoa. Recarregue a página para ver a versão mais recente.');
    }
    if (['CANCELADO', 'CONCLUIDO'].includes(existing.status)) {
      throw conflict(`Orçamentos ${existing.status === 'CANCELADO' ? 'cancelados' : 'concluídos'} não podem ser editados. Altere o status primeiro, se necessário.`);
    }

    const customerId = input.customer_id ?? existing.customer_id;
    const [customer, lookup, settings] = await Promise.all([
      CustomersRepository.require(co, customerId).catch(() => {
        throw badRequest('Cliente selecionado não foi encontrado.');
      }),
      loadCatalogs(co),
      settingsFor(co)
    ]);

    const pricing = resolvePricing(input, settings, existing);
    const rawItems: RawItemInput[] = input.items ?? (existing.items as unknown as RawItemInput[]);
    const resolved = resolveItems(rawItems, lookup, { requireMaterial: true });
    // No cálculo de edição, itens existentes preservam o preço do material já negociado quando não reenviado
    const calc = calculateFullQuote({ items: resolved, ...pricing });

    const now = nowIso();
    const issueDate = input.issue_date ?? existing.issue_date;
    const expiration = input.expiration_date ?? existing.expiration_date;
    if (expiration < issueDate) throw badRequest('A validade não pode ser anterior à data de emissão.');

    const core: QuoteCore = {
      ...existing,
      customer_id: customer.id,
      customer,
      issue_date: issueDate,
      expiration_date: expiration,
      delivery_deadline: input.delivery_deadline ?? existing.delivery_deadline,
      payment_terms: input.payment_terms ?? existing.payment_terms,
      pricing_method: pricing.pricing_method,
      profit_margin: pricing.profit_margin,
      markup_factor: pricing.markup_factor,
      subtotal: calc.final_total,
      material_cost: calc.material_cost,
      finishing_cost: calc.finishing_cost,
      service_cost: calc.service_cost,
      labor_cost: calc.labor_cost,
      freight_mode: pricing.freight_mode,
      freight_cost: calc.freight_cost,
      freight_distance_km: pricing.freight_distance_km,
      freight_rate_per_km: pricing.freight_rate_per_km,
      freight_distribution: pricing.freight_distribution,
      other_cost: calc.other_cost,
      total_cost: calc.total_cost,
      profit_amount: calc.profit_amount,
      final_total: calc.final_total,
      installation_included: input.installation_included ?? existing.installation_included,
      notes: input.notes ?? existing.notes,
      items: stampItems(calc.items, id, now).map((it) => {
        const prev = existing.items.find((p) => p.id === it.id);
        return prev ? { ...it, created_at: prev.created_at ?? it.created_at } : it;
      }),
      version: currentVersion + 1,
      updated_at: now,
      labor_cost_global: calc.labor_cost_global,
      other_cost_global: calc.other_cost_global
    };

    const ops: TxOp[] = [QuotesRepository.putMetaOp(core, currentVersion)];

    // ---- cronograma de pagamentos -------------------------------------------------
    const paymentsAfter = await this.syncPayments(co, agg, core, customer, input.payments, ops, now);

    // ---- instalação ----------------------------------------------------------------
    let installations = agg.installations;
    if (input.installation_included === true && !agg.installations.some((i) => i.status !== 'CANCELADA')) {
      const inst = this.buildInstallation(co, core, customer, input.installation_details, now);
      ops.push(InstallationsRepository.putOp(co, inst));
      installations = [...installations, inst];
    } else if (input.installation_included === false) {
      installations = installations.map((i) => {
        if (i.status === 'AGENDADA') {
          const cancelled = { ...i, status: 'CANCELADA' as const };
          ops.push(InstallationsRepository.putOp(co, cancelled));
          return cancelled;
        }
        return i;
      });
    }
    // nome/nº denormalizados nas instalações
    if (customer.name !== existing.customer?.name) {
      installations = installations.map((i) => {
        const updated = { ...i, customer_name: customer.name };
        ops.push(InstallationsRepository.putOp(co, updated));
        return updated;
      });
    }

    ops.push(
      QuotesRepository.historyOp(co, {
        quote_id: id, action: 'EDICAO', user_id: auth.userId, user_name: auth.name,
        summary: historyLine('Orçamento editado', core),
        old_data: { final_total: existing.final_total, items: existing.items.length },
        new_data: { final_total: core.final_total, items: core.items.length }
      }),
      auditTxOp({
        company_id: co, user_id: auth.userId, user_name: auth.name, action: 'EDICAO_ORCAMENTO', entity: 'quotes', entity_id: id,
        old_data: { final_total: existing.final_total, status: existing.status },
        new_data: { final_total: core.final_total, status: core.status }
      })
    );

    if (ops.length > 100) throw badRequest('Orçamento com itens demais para uma única gravação.');
    await transactWrite(ops);
    return toView({ quote: core, payments: paymentsAfter, installations, history: agg.history }, customer);
  },

  /** Atualiza as parcelas respeitando as já pagas. Acrescenta as operações em `ops`. */
  async syncPayments(co: string, agg: QuoteAggregate, core: QuoteCore, customer: Customer, desired: PaymentInput[] | undefined, ops: TxOp[], now: string): Promise<PaymentRecord[]> {
    const meta = { company_id: co, quote_id: core.id, quote_number: core.quote_number, customer_name: customer.name };

    if (desired) {
      const schedule = buildSchedule(core.final_total, desired);
      const paid = agg.payments.filter((p) => p.status === 'PAGO');
      const desiredIds = new Set(desired.map((d) => d.id).filter(Boolean));
      for (const p of paid) {
        const idx = desired.findIndex((d) => d.id === p.id);
        if (idx === -1) throw conflict(`A parcela já paga "${p.description}" não pode ser removida.`);
        if (Math.abs(schedule[idx].amount - p.amount) > 0.005) throw conflict(`O valor da parcela já paga "${p.description}" não pode ser alterado.`);
      }
      const result: PaymentRecord[] = [];
      schedule.forEach((s, i) => {
        const prev = agg.payments.find((p) => p.id === desired[i].id);
        if (desired[i].id && !prev) throw badRequest('Parcela informada não pertence a este orçamento.');
        const rec: PaymentRecord = prev
          ? { ...prev, ...meta, description: s.description, amount: s.amount, percentage: s.percentage, due_date: s.due_date, updated_at: now }
          : { id: newId('pay'), ...meta, description: s.description, amount: s.amount, percentage: s.percentage, due_date: s.due_date, paid_date: null, status: 'PENDENTE', created_at: now, updated_at: now };
        result.push(rec);
        ops.push(PaymentsRepository.putOp(co, rec));
      });
      for (const p of agg.payments) if (!desiredIds.has(p.id)) ops.push(PaymentsRepository.deleteOp(co, core.id, p.id));
      return result;
    }

    // Sem cronograma novo: mantém as parcelas e ajusta as em aberto se o total mudou.
    const totalChanged = Math.abs(agg.payments.reduce((a, p) => a + p.amount, 0) - core.final_total) > 0.005;
    const renamed = customer.name !== agg.quote.customer?.name;
    if (!totalChanged && !renamed) return agg.payments;

    let current = agg.payments;
    if (totalChanged) {
      const r = reconcileSchedule(agg.payments, core.final_total, addDays(todayIso(), 10));
      const changedById = new Map(r.changed.map((p) => [p.id, p]));
      current = agg.payments.map((p) => (changedById.has(p.id) ? { ...p, ...changedById.get(p.id)!, updated_at: now } : p));
      for (const a of r.added) {
        current.push({ id: newId('pay'), ...meta, description: a.description, amount: a.amount, percentage: a.percentage, due_date: a.due_date, paid_date: null, status: 'PENDENTE', created_at: now, updated_at: now });
      }
    }
    current = current.map((p) => ({ ...p, ...meta }));
    for (const p of current) ops.push(PaymentsRepository.putOp(co, p));
    return current;
  },

  async updateStatus(auth: AuthContext, id: string, status: QuoteStatus): Promise<QuoteView> {
    const co = auth.companyId;
    const agg = await QuotesRepository.requireAggregate(co, id);
    const old = agg.quote.status;
    if (old === status) return toView(agg);
    const now = nowIso();
    const core: QuoteCore = { ...agg.quote, status, version: (agg.quote.version ?? 0) + 1, updated_at: now };
    await transactWrite([
      QuotesRepository.putMetaOp(core, agg.quote.version ?? 0),
      QuotesRepository.historyOp(co, { quote_id: id, action: 'STATUS', user_id: auth.userId, user_name: auth.name, summary: `Status alterado de ${old} para ${status}`, old_data: { status: old }, new_data: { status } }),
      auditTxOp({ company_id: co, user_id: auth.userId, user_name: auth.name, action: 'STATUS_ALTERADO', entity: 'quotes', entity_id: id, old_data: { status: old }, new_data: { status } })
    ]);
    return toView({ ...agg, quote: core });
  },

  async duplicate(auth: AuthContext, id: string): Promise<QuoteView> {
    const co = auth.companyId;
    const agg = await QuotesRepository.requireAggregate(co, id);
    const o = agg.quote;
    const customer = await CustomersRepository.get(co, o.customer_id);
    if (!customer) throw badRequest('O cliente do orçamento original não existe mais.');

    const base = agg.payments.length ? agg.payments : [];
    const offsets = base.map((p) => Math.round((Date.parse(p.due_date) - Date.parse(o.issue_date)) / 86400000));
    const created = await this.create(auth, {
      customer_id: o.customer_id,
      delivery_deadline: o.delivery_deadline,
      payment_terms: o.payment_terms,
      notes: `${o.notes || ''} [Duplicado de ${o.quote_number}]`.trim(),
      pricing_method: o.pricing_method,
      profit_margin: o.profit_margin,
      markup_factor: o.markup_factor,
      freight_mode: o.freight_mode,
      freight_cost: o.freight_cost,
      freight_distance_km: o.freight_distance_km,
      freight_rate_per_km: o.freight_rate_per_km,
      freight_distribution: o.freight_distribution,
      labor_cost_global: o.labor_cost_global,
      other_cost_global: o.other_cost_global,
      installation_included: false,
      items: o.items.map((it) => ({
        material_id: it.material_id,
        description: it.description,
        quantity: it.quantity,
        length_cm: it.length_cm,
        width_cm: it.width_cm,
        thickness_cm: it.thickness_cm,
        material_price_per_m2: it.material_price_per_m2,
        manual_material_cost: it.manual_material_cost ?? null,
        manual_pricing: it.manual_pricing === true,
        manual_price: it.manual_price ?? null,
        manual_area_m2: it.manual_area_m2 ?? null,
        manual_linear_m: it.manual_linear_m ?? null,
        finishes: it.finishes.map((f) => ({ finish_id: f.finish_id, price: f.price, quantity: f.quantity })),
        services: it.services.map((s) => ({ service_id: s.service_id, price: s.price, quantity: s.quantity })),
        cutting_cost: it.cutting_cost,
        installation_cost: it.installation_cost,
        labor_cost: it.labor_cost,
        other_cost: it.other_cost,
        notes: it.notes
      })),
      payments: base.length
        ? base.map((p, i) => ({ description: p.description, percentage: p.percentage, due_date: addDays(todayIso(), Math.max(0, offsets[i])) }))
        : undefined
    });
    await auditTxOpSafe(auth, created.id, id, created.quote_number);
    return created;
  },

  async remove(auth: AuthContext, id: string): Promise<void> {
    const co = auth.companyId;
    const agg = await QuotesRepository.requireAggregate(co, id);
    if (agg.payments.some((p) => p.status === 'PAGO' || p.status === 'PARCIAL')) {
      throw conflict('Este orçamento possui pagamentos recebidos e não pode ser excluído. Altere o status para Cancelado.');
    }
    await QuotesRepository.deleteAggregate(co, id);
    await auditLogSafe(auth, 'EXCLUSAO_ORCAMENTO', id, { quote_number: agg.quote.quote_number, customer: agg.quote.customer?.name, final_total: agg.quote.final_total });
  }
};

async function auditLogSafe(auth: AuthContext, action: string, entityId: string, oldData: unknown) {
  await AuditLogsRepository.log({ company_id: auth.companyId, user_id: auth.userId, user_name: auth.name, action, entity: 'quotes', entity_id: entityId, old_data: oldData });
}
async function auditTxOpSafe(auth: AuthContext, createdId: string, originalId: string, number: string) {
  await AuditLogsRepository.log({ company_id: auth.companyId, user_id: auth.userId, user_name: auth.name, action: 'DUPLICACAO_ORCAMENTO', entity: 'quotes', entity_id: createdId, new_data: { new_quote_number: number, original_id: originalId } });
}
