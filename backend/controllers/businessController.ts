import { ExportService } from '../services/exportService.js';
import { todayIso } from '../services/paymentSchedule.js';
import { ok, type Handler } from '../core/http.js';
import { AuditLogsRepository } from '../repositories/auditRepository.js';
import { CatalogService, CuttingPlanService, CustomerService, FinanceService, InstallationService, OffcutService, SettingsService } from '../services/domainServices.js';
import { DashboardService } from '../services/dashboardService.js';
import { QuoteService } from '../services/quoteService.js';
import {
  auditQuery, calculateQuoteSchema, createCustomerSchema, consumeOffcutsSchema, cuttingPlanSchema, listCuttingPlansQuery, listOffcutsQuery, offcutSchema, createInstallationSchema, createQuoteSchema, dashboardQuery, financeQuery,
  finishSchema, logoUploadSchema, listCatalogQuery, listCustomersQuery, listInstallationsQuery, listQuotesQuery, materialSchema, paymentStatusBody,
  quoteStatusBody, serviceSchema, updateCustomerSchema, updateInstallationSchema, updateQuoteSchema, updateSettingsSchema
} from '../validators/schemas.js';

// ---- dashboard
export const dashboard: Handler = async (ctx) => ok(await DashboardService.build(ctx.auth!, dashboardQuery.parse(ctx.query).months));

// ---- clientes
export const listCustomers: Handler = async (ctx) => ok(await CustomerService.list(ctx.auth!, listCustomersQuery.parse(ctx.query)));
export const getCustomer: Handler = async (ctx) => ok(await CustomerService.get(ctx.auth!, ctx.params.id));
export const createCustomer: Handler = async (ctx) => ok(await CustomerService.create(ctx.auth!, createCustomerSchema.parse(ctx.body) as never), 201);
export const updateCustomer: Handler = async (ctx) => ok(await CustomerService.update(ctx.auth!, ctx.params.id, updateCustomerSchema.parse(ctx.body) as never));
export const deleteCustomer: Handler = async (ctx) => {
  await CustomerService.remove(ctx.auth!, ctx.params.id);
  return ok({ message: 'Cliente excluído com sucesso.' });
};

// ---- catálogos (materiais, acabamentos, serviços)
const catalog = (kind: 'materials' | 'finishes' | 'services', schema: typeof materialSchema | typeof finishSchema | typeof serviceSchema, label: string) => ({
  list: (async (ctx) => ok(await CatalogService.list(ctx.auth!, kind, listCatalogQuery.parse(ctx.query)))) as Handler,
  create: (async (ctx) => ok(await CatalogService.create(ctx.auth!, kind, schema.parse(ctx.body)), 201)) as Handler,
  update: (async (ctx) => ok(await CatalogService.update(ctx.auth!, kind, ctx.params.id, (schema as typeof materialSchema).partial().parse(ctx.body)))) as Handler,
  remove: (async (ctx) => {
    await CatalogService.remove(ctx.auth!, kind, ctx.params.id);
    return ok({ message: `${label} excluído com sucesso.` });
  }) as Handler
});
export const materials = catalog('materials', materialSchema, 'Material');
export const finishes = catalog('finishes', finishSchema, 'Acabamento');
export const services = catalog('services', serviceSchema, 'Serviço');

// ---- orçamentos
export const calculatePreview: Handler = async (ctx) => ok(await QuoteService.preview(ctx.auth!, calculateQuoteSchema.parse(ctx.body) as never));
export const listQuotes: Handler = async (ctx) => ok(await QuoteService.list(ctx.auth!, listQuotesQuery.parse(ctx.query)));
export const getQuote: Handler = async (ctx) => ok(await QuoteService.get(ctx.auth!, ctx.params.id));
export const createQuote: Handler = async (ctx) => ok(await QuoteService.create(ctx.auth!, createQuoteSchema.parse(ctx.body) as never), 201);
export const updateQuote: Handler = async (ctx) => ok(await QuoteService.update(ctx.auth!, ctx.params.id, updateQuoteSchema.parse(ctx.body) as never));
export const duplicateQuote: Handler = async (ctx) => ok(await QuoteService.duplicate(ctx.auth!, ctx.params.id), 201);
export const updateQuoteStatus: Handler = async (ctx) => ok(await QuoteService.updateStatus(ctx.auth!, ctx.params.id, quoteStatusBody.parse(ctx.body).status));
export const deleteQuote: Handler = async (ctx) => {
  await QuoteService.remove(ctx.auth!, ctx.params.id);
  return ok({ message: 'Orçamento excluído com sucesso.' });
};

// ---- financeiro
const csvResult = (data: string, name: string) => ({ raw: { contentType: 'text/csv; charset=utf-8', data, filename: `${name}-${todayIso()}.csv` } });
export const exportQuotes: Handler = async (ctx) => csvResult(await ExportService.quotes(ctx.auth!, listQuotesQuery.pick({ status: true, startDate: true, endDate: true }).parse(ctx.query)), 'orcamentos');
export const exportFinance: Handler = async (ctx) => csvResult(await ExportService.payments(ctx.auth!, financeQuery.pick({ status: true, from: true, to: true }).parse(ctx.query)), 'financeiro');
export const finance: Handler = async (ctx) => ok(await FinanceService.overview(ctx.auth!, financeQuery.parse(ctx.query)));
export const updatePaymentStatus: Handler = async (ctx) => {
  const { status, paid_date } = paymentStatusBody.parse(ctx.body);
  return ok(await FinanceService.updateStatus(ctx.auth!, ctx.params.id, status, paid_date));
};

// ---- instalações
export const listInstallations: Handler = async (ctx) => ok(await InstallationService.list(ctx.auth!, listInstallationsQuery.parse(ctx.query)));
export const createInstallation: Handler = async (ctx) => ok(await InstallationService.create(ctx.auth!, createInstallationSchema.parse(ctx.body)), 201);
export const updateInstallation: Handler = async (ctx) => ok(await InstallationService.update(ctx.auth!, ctx.params.id, updateInstallationSchema.parse(ctx.body)));

// ---- configurações e auditoria
export const getLogo: Handler = async (ctx) => {
  const { data, contentType } = await SettingsService.readLogo(ctx.auth!);
  return { raw: { contentType, data, cacheControl: 'private, max-age=300' } };
};
export const setLogo: Handler = async (ctx) => ok(await SettingsService.setLogo(ctx.auth!, logoUploadSchema.parse(ctx.body).data_url));
export const removeLogo: Handler = async (ctx) => ok(await SettingsService.removeLogo(ctx.auth!));
export const getSettings: Handler = async (ctx) => ok(await SettingsService.get(ctx.auth!));
export const updateSettings: Handler = async (ctx) => ok(await SettingsService.update(ctx.auth!, updateSettingsSchema.parse(ctx.body) as never));
export const listAudit: Handler = async (ctx) => {
  const q = auditQuery.parse(ctx.query);
  return ok(await AuditLogsRepository.list(ctx.auth!.companyId, { limit: q.limit, cursor: q.cursor, entity: q.entity }));
};

// ---- plano de corte
export const getCuttingPlan: Handler = async (ctx) => ok(await CuttingPlanService.get(ctx.auth!, ctx.params.id));
export const saveCuttingPlan: Handler = async (ctx) => ok(await CuttingPlanService.save(ctx.auth!, ctx.params.id, cuttingPlanSchema.parse(ctx.body)));
export const deleteCuttingPlan: Handler = async (ctx) => {
  await CuttingPlanService.remove(ctx.auth!, ctx.params.id);
  return ok({ message: 'Plano de corte excluído.' });
};
export const listCuttingPlans: Handler = async (ctx) => ok(await CuttingPlanService.list(ctx.auth!, listCuttingPlansQuery.parse(ctx.query)));

// ---- estoque de sobras
export const listOffcuts: Handler = async (ctx) => ok(await OffcutService.list(ctx.auth!, listOffcutsQuery.parse(ctx.query)));
export const createOffcut: Handler = async (ctx) => ok(await OffcutService.create(ctx.auth!, offcutSchema.parse(ctx.body)), 201);
export const updateOffcut: Handler = async (ctx) => ok(await OffcutService.update(ctx.auth!, ctx.params.id, offcutSchema.partial().parse(ctx.body)));
export const deleteOffcut: Handler = async (ctx) => {
  await OffcutService.remove(ctx.auth!, ctx.params.id);
  return ok({ message: 'Sobra excluída com sucesso.' });
};
export const consumeOffcuts: Handler = async (ctx) => ok(await OffcutService.consume(ctx.auth!, consumeOffcutsSchema.parse(ctx.body).items));
