export type UserRole = 'ADMIN' | 'ORCAMENTISTA' | 'VENDEDOR';

export type QuoteStatus = 
  | 'RASCUNHO' 
  | 'ENVIADO' 
  | 'EM_ANALISE' 
  | 'APROVADO' 
  | 'RECUSADO' 
  | 'EXPIRADO' 
  | 'CANCELADO' 
  | 'CONCLUIDO';

/** MANUAL: sem lucro automático; o preço de venda de cada peça é digitado. */
export type PricingMethod = 'MARGIN' | 'MARKUP' | 'MANUAL';
export type FreightMode = 'FIXO' | 'POR_KM' | 'MANUAL';
export type FreightDistribution = 'GLOBAL' | 'PECA';
export type PricingType = 'FIXO' | 'POR_UNIDADE' | 'POR_METRO' | 'POR_M2';
export type PaymentStatus = 'PENDENTE' | 'PARCIAL' | 'PAGO' | 'ATRASADO';
export type InstallationStatus = 'AGENDADA' | 'EM_ANDAMENTO' | 'CONCLUIDA' | 'CANCELADA';

export interface Company {
  id: string;
  name: string;
  trade_name: string;
  document: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  zip_code: string;
  state_registration?: string;
  logo?: string;
  /** Chave do objeto no S3 quando o logotipo está no bucket (não é enviada ao navegador). */
  logo_key?: string;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  company_id: string;
  name: string;
  email: string;
  password_hash?: string;
  role: UserRole;
  active: boolean;
  /** Incrementado ao trocar senha/encerrar sessões: invalida tokens antigos. */
  token_version?: number;
  /** Verdadeiro quando a senha ainda é a padrão herdada da base de demonstração. */
  must_change_password?: boolean;
  last_login_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  company_id: string;
  name: string;
  document?: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  notes?: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Material {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  price_per_m2: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

/** Sobra ou chapa avulsa guardada no estoque da marmoraria. Medidas em milímetros. */
export interface Offcut {
  id: string;
  company_id: string;
  label: string;
  material_name?: string;
  width_mm: number;
  height_mm: number;
  qty: number;
  grain: 'horizontal' | 'vertical' | 'none';
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface Finish {
  id: string;
  company_id: string;
  name: string;
  pricing_type: PricingType;
  price: number;
  unit: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceItem {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  pricing_type: PricingType;
  price: number;
  unit: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ItemFinishSelected {
  finish_id: string;
  name: string;
  pricing_type: PricingType;
  price: number;
  quantity: number;
  /** Medida realmente cobrada (m, m² ou unidades), considerando a metragem manual da peça. */
  applied_quantity?: number;
  unit: string;
  total: number;
}

export interface ItemServiceSelected {
  service_id: string;
  name: string;
  pricing_type: PricingType;
  price: number;
  quantity: number;
  /** Medida realmente cobrada (m, m² ou unidades), considerando a metragem manual da peça. */
  applied_quantity?: number;
  unit: string;
  total: number;
}

export interface QuoteItem {
  id: string;
  quote_id: string;
  material_id: string;
  material_name?: string;
  description: string;
  quantity: number;
  length_cm: number;
  width_cm: number;
  thickness_cm: number;
  area_m2: number;
  total_area_m2: number;
  material_price_per_m2: number;
  /** Valor do material digitado à mão (null/ausente = calculado por área × preço/m²). */
  manual_material_cost?: number | null;
  /** Preço de venda da peça (total) digitado à mão; só vale no método MANUAL. */
  /** Peça com preço manual: o lucro automático não é aplicado a ela. */
  manual_pricing?: boolean;
  manual_price?: number | null;
  /** Área total (m²) e metros lineares informados à mão (null = calculado pelas medidas). */
  manual_area_m2?: number | null;
  manual_linear_m?: number | null;
  material_cost: number;
  finishing_cost: number;
  service_cost: number;
  cutting_cost: number;
  installation_cost: number;
  labor_cost: number;
  freight_cost: number;
  other_cost: number;
  total_cost: number;
  profit_amount: number;
  unit_price: number;
  total_price: number;
  finishes: ItemFinishSelected[];
  services: ItemServiceSelected[];
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface QuotePayment {
  id: string;
  quote_id: string;
  description: string;
  percentage: number;
  amount: number;
  due_date: string;
  paid_date?: string | null;
  status: PaymentStatus;
  created_at?: string;
  updated_at?: string;
}

export interface Installation {
  id: string;
  quote_id: string;
  quote_number?: string;
  customer_name?: string;
  scheduled_date: string;
  scheduled_time?: string;
  address: string;
  responsible_team?: string;
  status: InstallationStatus;
  notes?: string;
  created_at: string;
}

export interface CompanySettings {
  id: string;
  company_id: string;
  pricing_method: PricingMethod;
  default_profit_margin: number; // e.g. 35 (%)
  default_markup: number;        // e.g. 1.50
  default_freight_type: FreightMode;
  default_freight_value: number;
  default_delivery_days: string;
  default_validity_days: number;
  default_payment_terms: string;
  created_at: string;
  updated_at: string;
}

export interface Quote {
  id: string;
  company_id: string;
  customer_id: string;
  customer?: Customer;
  quote_number: string;
  status: QuoteStatus;
  issue_date: string;
  expiration_date: string;
  delivery_deadline: string;
  payment_terms: string;
  pricing_method: PricingMethod;
  profit_margin: number; // %
  markup_factor: number;
  subtotal: number;
  material_cost: number;
  finishing_cost: number;
  service_cost: number;
  labor_cost: number;
  freight_mode: FreightMode;
  freight_cost: number;
  freight_distance_km?: number;
  freight_rate_per_km?: number;
  freight_distribution: FreightDistribution;
  other_cost: number;
  /** Custos globais (não ligados a uma peça) informados no orçamento. */
  labor_cost_global?: number;
  other_cost_global?: number;
  total_cost: number;
  profit_amount: number;
  final_total: number;
  installation_included: boolean;
  notes?: string;
  created_by: string;
  created_by_name?: string;
  items: QuoteItem[];
  payments: QuotePayment[];
  installation?: Installation | null;
  /** Controle de concorrência otimista (incrementa a cada gravação). */
  version?: number;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  company_id: string;
  user_id?: string;
  user_name?: string;
  action: string;
  entity: string;
  entity_id?: string;
  old_data?: unknown;
  new_data?: unknown;
  created_at: string;
}

export interface CuttingPlanPiece {
  id: string;
  label: string;
  /** milímetros */
  width: number;
  height: number;
  qty: number;
  rotate: boolean;
  /** Lados com acabamento: 'top' | 'bottom' | 'left' | 'right'. */
  edges?: string[];
  /** Recortes: cuba, cooktop ou outro. */
  cutouts?: { kind: string; qty: number }[];
}

export interface CuttingPlan {
  quote_id: string;
  quote_number?: string;
  customer_id?: string;
  customer_name?: string;
  config: {
    sheet_width_cm: number;
    sheet_height_cm: number;
    kerf_mm: number;
    trim_mm: number;
    algorithm: string;
    /** Veio da chapa inteira: 'horizontal' (padrão), 'vertical' ou 'none'. */
    grain?: string;
    /** Sobras e chapas avulsas usadas antes de abrir chapa inteira. Medidas em mm. */
    /** Posições escolhidas à mão (chave = id da peça#número). Medidas em mm. */
    manual_layout?: Record<string, { sheet: number; x: number; y: number; rotated: boolean }>;
    extra_sheets?: { id: string; label: string; width_mm: number; height_mm: number; qty: number; grain: string; stock_id?: string }[];
    /** true depois de dar baixa das sobras usadas no estoque (evita baixar duas vezes). */
    stock_deducted?: boolean;
    /** Preço do m² da chapa inteira (R$), usado no custo do plano. */
    price_per_m2?: number;
  };
  pieces: CuttingPlanPiece[];
  sheet_count: number;
  utilization: number;
  created_at: string;
  updated_at: string;
}
