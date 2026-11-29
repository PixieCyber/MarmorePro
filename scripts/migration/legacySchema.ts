import { z } from 'zod';

/** Validação (tolerante a campos extras) dos registros do arquivo JSON legado. */
const ts = z.string().min(1);
const str = z.string();

export const legacyCompany = z.object({ id: z.string().min(1), name: z.string().min(1), created_at: ts, updated_at: ts }).passthrough();
export const legacyUser = z.object({
  id: z.string().min(1), company_id: z.string().min(1), name: z.string().min(1), email: z.string().email(),
  password_hash: z.string().optional(), role: z.enum(['ADMIN', 'ORCAMENTISTA', 'VENDEDOR']), active: z.boolean(), created_at: ts, updated_at: ts
}).passthrough();
export const legacyCustomer = z.object({ id: z.string().min(1), company_id: z.string().min(1), name: z.string().min(1), phone: str.optional().default(''), active: z.boolean(), created_at: ts, updated_at: ts }).passthrough();
export const legacyMaterial = z.object({ id: z.string().min(1), company_id: z.string().min(1), name: z.string().min(1), price_per_m2: z.number().min(0), active: z.boolean(), created_at: ts, updated_at: ts }).passthrough();
export const legacyPriced = z.object({
  id: z.string().min(1), company_id: z.string().min(1), name: z.string().min(1),
  pricing_type: z.enum(['FIXO', 'POR_UNIDADE', 'POR_METRO', 'POR_M2']), price: z.number().min(0), unit: str.optional().default('un'), active: z.boolean(), created_at: ts, updated_at: ts
}).passthrough();
export const legacySettings = z.object({ id: z.string().min(1), company_id: z.string().min(1), pricing_method: z.enum(['MARGIN', 'MARKUP']) }).passthrough();
export const legacyItem = z.object({
  id: z.string().min(1), material_id: z.string().min(1), description: z.string(), quantity: z.number().positive(),
  length_cm: z.number().positive(), width_cm: z.number().positive(), total_cost: z.number(), total_price: z.number()
}).passthrough();
export const legacyQuote = z.object({
  id: z.string().min(1), company_id: z.string().min(1), customer_id: z.string().min(1), quote_number: z.string().min(1),
  status: z.enum(['RASCUNHO', 'ENVIADO', 'EM_ANALISE', 'APROVADO', 'RECUSADO', 'EXPIRADO', 'CANCELADO', 'CONCLUIDO']),
  issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), expiration_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  final_total: z.number().min(0), items: z.array(legacyItem).min(1), created_at: ts, updated_at: ts
}).passthrough();
export const legacyPayment = z.object({
  id: z.string().min(1), quote_id: z.string().min(1), description: z.string(), amount: z.number().min(0),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), status: z.enum(['PENDENTE', 'PARCIAL', 'PAGO', 'ATRASADO'])
}).passthrough();
export const legacyInstallation = z.object({
  id: z.string().min(1), quote_id: z.string().min(1), scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  address: z.string(), status: z.enum(['AGENDADA', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA']), created_at: ts
}).passthrough();
export const legacyAudit = z.object({ id: z.string().min(1), company_id: z.string().min(1), action: z.string().min(1), entity: z.string(), created_at: ts }).passthrough();

export const legacyFile = z.object({
  companies: z.array(z.unknown()).default([]), users: z.array(z.unknown()).default([]), customers: z.array(z.unknown()).default([]),
  materials: z.array(z.unknown()).default([]), finishes: z.array(z.unknown()).default([]), services: z.array(z.unknown()).default([]),
  quotes: z.array(z.unknown()).default([]), payments: z.array(z.unknown()).default([]), installations: z.array(z.unknown()).default([]),
  settings: z.array(z.unknown()).default([]), audit_logs: z.array(z.unknown()).default([])
});
