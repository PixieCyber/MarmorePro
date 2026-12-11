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

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  company_id: string;
  /** Verdadeiro quando a senha ainda é a padrão: o sistema exige a troca antes de continuar. */
  must_change_password?: boolean;
  /** Permissões calculadas pelo servidor (usadas apenas para exibir/ocultar botões). */
  permissions?: string[];
  active?: boolean;
  last_login_at?: string;
}

/** Página de resultados com cursor (paginação do DynamoDB). */
export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export interface QuoteHistoryEntry {
  id: string;
  quote_id: string;
  action: string;
  user_name?: string;
  summary?: string;
  created_at: string;
}

export interface Company {
  id: string;
  name: string;
  trade_name: string;
  document: string;
  state_registration?: string;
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
  logo?: string;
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
  quotes?: Quote[];
  stats?: {
    total_quotes_count: number;
    approved_quotes_count: number;
    total_quoted: number;
    total_approved: number;
  };
}

export interface Material {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  price_per_m2: number;
  active: boolean;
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
  id?: string;
  quote_id?: string;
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
}

export interface QuotePayment {
  id?: string;
  quote_id?: string;
  quote_number?: string;
  customer_name?: string;
  description: string;
  percentage: number;
  amount: number;
  due_date: string;
  paid_date?: string | null;
  status: PaymentStatus;
}

export interface Installation {
  id?: string;
  quote_id: string;
  quote_number?: string;
  customer_name?: string;
  scheduled_date: string;
  scheduled_time?: string;
  address: string;
  responsible_team?: string;
  status: InstallationStatus;
  notes?: string;
  created_at?: string;
}

export interface CompanySettings {
  id?: string;
  company_id?: string;
  pricing_method?: PricingMethod;
  default_pricing_method?: PricingMethod;
  default_profit_margin?: number;
  default_markup?: number;
  default_markup_factor?: number;
  default_freight_type?: FreightMode;
  default_freight_value?: number;
  default_freight_rate_per_km?: number;
  default_delivery_days?: string;
  default_delivery_deadline?: string;
  default_validity_days?: number;
  default_expiration_days?: number;
  default_payment_terms?: string;
}

export interface Quote {
  id: string;
  company_id: string;
  customer_id: string;
  customer?: Customer;
  company?: Company;
  quote_number: string;
  status: QuoteStatus;
  issue_date: string;
  expiration_date: string;
  delivery_deadline: string;
  payment_terms: string;
  pricing_method: PricingMethod;
  profit_margin: number;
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
  total_cost: number;
  profit_amount: number;
  final_total: number;
  installation_included: boolean;
  notes?: string;
  created_by: string;
  created_by_name?: string;
  items: QuoteItem[];
  /** Presente apenas nas listagens (os itens não vêm junto). */
  items_count?: number;
  payments: QuotePayment[];
  installation?: Installation | null;
  history?: QuoteHistoryEntry[];
  /** Controle de concorrência: enviado de volta ao salvar. */
  version?: number;
  labor_cost_global?: number;
  other_cost_global?: number;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  company_id: string;
  user_id?: string;
  user_name?: string;
  action: string;
  entity?: string;
  entity_type?: string;
  entity_id?: string;
  ip_address?: string;
  changes?: Record<string, unknown>;
  old_data?: Record<string, unknown>;
  new_data?: Record<string, unknown>;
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
