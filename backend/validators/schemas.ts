import { z } from 'zod';
import { booleanQuery, email, id, isoDate, longText, money, optionalText, paginationQuery, requiredText, text } from './common.js';

export const roleSchema = z.enum(['ADMIN', 'ORCAMENTISTA', 'VENDEDOR']);
export const pricingTypeSchema = z.enum(['FIXO', 'POR_UNIDADE', 'POR_METRO', 'POR_M2']);
export const quoteStatusSchema = z.enum(['RASCUNHO', 'ENVIADO', 'EM_ANALISE', 'APROVADO', 'RECUSADO', 'EXPIRADO', 'CANCELADO', 'CONCLUIDO']);
export const paymentStatusSchema = z.enum(['PENDENTE', 'PARCIAL', 'PAGO', 'ATRASADO']);
export const installationStatusSchema = z.enum(['AGENDADA', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA']);

// ---------------------------------------------------------------- auth
const passwordRule = z
  .string()
  .min(8, 'A senha deve ter ao menos 8 caracteres.')
  .max(128)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'A senha deve conter letras e números.')
  .refine((p) => p.toLowerCase() !== 'admin123', 'Escolha uma senha diferente da padrão.');

export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token: z.string().min(20).max(200), password: passwordRule });
export const changePasswordSchema = z.object({ current_password: z.string().min(1).max(128), new_password: passwordRule });

export const createUserSchema = z.object({
  name: requiredText(120),
  email,
  role: roleSchema,
  password: passwordRule
});
export const updateUserSchema = z
  .object({ name: requiredText(120), role: roleSchema, active: z.boolean() })
  .partial();
export const adminResetPasswordSchema = z.object({ password: passwordRule });

// ---------------------------------------------------------------- clientes
const documentField = text(20).refine((v) => v === '' || /^[\d./-]{11,18}$/.test(v), 'CPF/CNPJ inválido.');
const phoneField = text(25).refine((v) => v === '' || /^[\d\s()+-]{8,25}$/.test(v), 'Telefone inválido.');

export const customerBase = z.object({
  name: requiredText(160),
  document: documentField.optional(),
  phone: phoneField.optional(),
  whatsapp: phoneField.optional(),
  email: z.union([email, z.literal('')]).optional(),
  address: optionalText(160),
  number: optionalText(20),
  complement: optionalText(80),
  neighborhood: optionalText(80),
  city: optionalText(80),
  state: optionalText(2),
  zip_code: optionalText(12),
  notes: longText(1000).optional(),
  active: z.boolean().optional()
});
export const createCustomerSchema = customerBase.transform((c) => ({ ...c, phone: c.phone ?? '', active: c.active ?? true }));
export const updateCustomerSchema = customerBase.partial();
export const listCustomersQuery = paginationQuery.extend({ query: text(80).optional(), city: text(80).optional(), active: booleanQuery.optional() });

// ---------------------------------------------------------------- catálogos
export const materialSchema = z.object({
  name: requiredText(120),
  description: longText(500).optional(),
  price_per_m2: money,
  active: z.boolean().optional()
});
export const offcutSchema = z.object({
  label: requiredText(80),
  material_name: text(120).optional(),
  width_mm: z.number().int().positive().max(20_000),
  height_mm: z.number().int().positive().max(20_000),
  qty: z.number().int().min(0).max(100),
  grain: z.enum(['horizontal', 'vertical', 'none']),
  notes: longText(300).optional()
});
export const listOffcutsQuery = paginationQuery.extend({ query: text(80).optional() });
export const consumeOffcutsSchema = z.object({
  items: z.array(z.object({ id: id, qty: z.number().int().positive().max(100) })).min(1).max(50)
});
export const finishSchema = z.object({
  name: requiredText(120),
  pricing_type: pricingTypeSchema,
  price: money,
  unit: text(10).optional(),
  active: z.boolean().optional()
});
export const serviceSchema = z.object({
  name: requiredText(120),
  description: longText(500).optional(),
  pricing_type: pricingTypeSchema,
  price: money,
  unit: text(10).optional(),
  active: z.boolean().optional()
});
export const listCatalogQuery = paginationQuery.extend({ active: booleanQuery.optional(), query: text(80).optional() });

// ---------------------------------------------------------------- orçamentos
const selectedFinish = z.object({
  finish_id: id,
  name: text(120).optional(),
  pricing_type: pricingTypeSchema.optional(),
  price: money.optional(),
  quantity: z.number().finite().min(0).max(100000).optional(),
  unit: text(10).optional()
});
const selectedService = z.object({
  service_id: id,
  name: text(120).optional(),
  pricing_type: pricingTypeSchema.optional(),
  price: money.optional(),
  quantity: z.number().finite().min(0).max(100000).optional(),
  unit: text(10).optional()
});

export const quoteItemSchema = z.object({
  id: id.optional(),
  material_id: id,
  description: requiredText(200),
  quantity: z.number().int('A quantidade deve ser um número inteiro.').min(1).max(10000),
  length_cm: z.number().finite().gt(0, 'Comprimento deve ser maior que zero.').max(10000),
  width_cm: z.number().finite().gt(0, 'Largura deve ser maior que zero.').max(10000),
  thickness_cm: z.number().finite().gt(0).max(100).optional(),
  material_price_per_m2: money.optional(),
  /** Valor TOTAL do material da peça digitado à mão (substitui área × preço/m²). Vazio = calculado. */
  manual_material_cost: money.nullable().optional(),
  manual_pricing: z.boolean().optional(),
  manual_price: money.nullable().optional(),
  manual_area_m2: z.number().finite().min(0).max(100000).nullable().optional(),
  manual_linear_m: z.number().finite().min(0).max(100000).nullable().optional(),
  finishes: z.array(selectedFinish).max(30).optional().default([]),
  services: z.array(selectedService).max(30).optional().default([]),
  cutting_cost: money.optional(),
  installation_cost: money.optional(),
  labor_cost: money.optional(),
  other_cost: money.optional(),
  notes: longText(500).optional()
});

export const paymentInputSchema = z.object({
  id: id.optional(),
  description: requiredText(120),
  percentage: z.number().min(0).max(100).optional(),
  amount: money.optional(),
  due_date: isoDate
});

export const installationDetailsSchema = z
  .object({
    scheduled_date: isoDate.optional(),
    scheduled_time: text(5).optional(),
    address: text(240).optional(),
    responsible_team: text(120).optional(),
    notes: longText(500).optional()
  })
  .optional();

const pricingFields = {
  pricing_method: z.enum(['MARGIN', 'MARKUP', 'MANUAL']).optional(),
  profit_margin: z.number().min(0).lt(100).optional(),
  markup_factor: z.number().gt(0).max(100).optional(),
  freight_mode: z.enum(['FIXO', 'POR_KM', 'MANUAL']).optional(),
  freight_cost: money.optional(),
  freight_distance_km: z.number().min(0).max(100000).optional(),
  freight_rate_per_km: money.optional(),
  freight_distribution: z.enum(['GLOBAL', 'PECA']).optional(),
  labor_cost_global: money.optional(),
  other_cost_global: money.optional()
};

export const calculateQuoteSchema = z.object({
  items: z.array(quoteItemSchema.partial({ material_id: true, description: true }).extend({ material_id: id.optional(), description: text(200).optional() })).max(200),
  ...pricingFields
});

export const createQuoteSchema = z.object({
  customer_id: id,
  issue_date: isoDate.optional(),
  expiration_date: isoDate.optional(),
  delivery_deadline: text(120).optional(),
  payment_terms: text(300).optional(),
  items: z.array(quoteItemSchema).min(1, 'O orçamento deve conter ao menos 1 peça.').max(200),
  installation_included: z.boolean().optional(),
  installation_details: installationDetailsSchema,
  payments: z.array(paymentInputSchema).max(36).optional(),
  notes: longText(2000).optional(),
  ...pricingFields
});

export const updateQuoteSchema = createQuoteSchema.partial().extend({
  /** Versão lida pelo cliente – habilita controle de concorrência otimista. */
  version: z.number().int().min(0).optional()
});

export const quoteStatusBody = z.object({ status: quoteStatusSchema });
export const listQuotesQuery = paginationQuery.extend({
  query: text(80).optional(),
  customer_id: id.optional(),
  status: quoteStatusSchema.optional(),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  minValue: z.coerce.number().min(0).optional(),
  maxValue: z.coerce.number().min(0).optional()
});

// ---------------------------------------------------------------- financeiro / instalações
export const paymentStatusBody = z.object({
  status: paymentStatusSchema,
  paid_date: isoDate.nullish()
});
export const financeQuery = paginationQuery.extend({
  status: paymentStatusSchema.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  months: z.coerce.number().int().min(1).max(60).optional()
});

export const createInstallationSchema = z.object({
  quote_id: id,
  scheduled_date: isoDate,
  scheduled_time: text(5).optional(),
  address: text(240).optional(),
  responsible_team: text(120).optional(),
  status: installationStatusSchema.optional(),
  notes: longText(500).optional()
});
export const updateInstallationSchema = z
  .object({
    scheduled_date: isoDate,
    scheduled_time: text(5),
    address: text(240),
    responsible_team: text(120),
    status: installationStatusSchema,
    notes: longText(500)
  })
  .partial();
export const listInstallationsQuery = paginationQuery.extend({ status: installationStatusSchema.optional(), from: isoDate.optional(), to: isoDate.optional() });

// ---------------------------------------------------------------- plano de corte
export const cuttingPlanSchema = z.object({
  config: z.object({
    sheet_width_cm: z.number().finite().positive().max(2000),
    sheet_height_cm: z.number().finite().positive().max(2000),
    kerf_mm: z.number().finite().min(0).max(50),
    trim_mm: z.number().finite().min(0).max(500),
    algorithm: z.enum(['auto', 'area', 'ladoCurto', 'ladoLongo']),
    grain: z.enum(['horizontal', 'vertical', 'none']).optional(),
    stock_deducted: z.boolean().optional(),
    price_per_m2: money.optional(),
    manual_layout: z
      .record(
        z.string().max(200),
        z.object({
          sheet: z.number().int().min(1).max(1000),
          x: z.number().int().min(0).max(40_000),
          y: z.number().int().min(0).max(40_000),
          rotated: z.boolean()
        })
      )
      .optional(),
    extra_sheets: z
      .array(
        z.object({
          id: id,
          label: text(60),
          width_mm: z.number().int().positive().max(20_000),
          height_mm: z.number().int().positive().max(20_000),
          qty: z.number().int().positive().max(100),
          grain: z.enum(['horizontal', 'vertical', 'none']),
          stock_id: id.optional()
        })
      )
      .max(30)
      .optional()
  }),
  pieces: z
    .array(
      z.object({
        id: id,
        label: text(120),
        width: z.number().int().positive().max(20_000),
        height: z.number().int().positive().max(20_000),
        qty: z.number().int().positive().max(500),
        rotate: z.boolean(),
        edges: z.array(z.enum(['top', 'bottom', 'left', 'right'])).max(4).optional(),
        cutouts: z.array(z.object({ kind: z.enum(['cuba', 'cooktop', 'outro']), qty: z.number().int().positive().max(50) })).max(10).optional()
      })
    )
    .max(300),
  sheet_count: z.number().int().min(0).max(1000),
  utilization: z.number().finite().min(0).max(1)
});
export const listCuttingPlansQuery = paginationQuery;

// ---------------------------------------------------------------- configurações
const logoField = z
  .string()
  .max(250_000)
  .refine((v) => v === '' || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) || /^\/api\/settings\/logo(\?v=[A-Za-z0-9]+)?$/.test(v), 'Logotipo inválido (use PNG, JPG ou WEBP).');

export const companyPatchSchema = z
  .object({
    name: requiredText(160),
    trade_name: text(160),
    document: documentField,
    state_registration: text(30),
    phone: phoneField,
    whatsapp: phoneField,
    email: z.union([email, z.literal('')]),
    address: text(160),
    number: text(20),
    complement: text(80),
    neighborhood: text(80),
    city: text(80),
    state: text(2),
    zip_code: text(12),
    logo: logoField
  })
  .partial();

export const logoUploadSchema = z.object({ data_url: z.string().max(400_000) });

export const settingsPatchSchema = z
  .object({
    pricing_method: z.enum(['MARGIN', 'MARKUP']),
    default_profit_margin: z.number().min(0).lt(100),
    default_markup: z.number().gt(0).max(100),
    default_freight_type: z.enum(['FIXO', 'POR_KM', 'MANUAL']),
    default_freight_value: money,
    default_delivery_days: text(120),
    default_validity_days: z.number().int().min(1).max(365),
    default_payment_terms: text(300)
  })
  .partial();

export const updateSettingsSchema = z.object({ company: companyPatchSchema.optional(), settings: settingsPatchSchema.optional() });

export const auditQuery = paginationQuery.extend({ entity: text(40).optional() });
export const dashboardQuery = z.object({ months: z.coerce.number().int().min(1).max(36).optional() });
