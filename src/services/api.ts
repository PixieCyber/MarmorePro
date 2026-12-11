import type {
  AuditLog, Company, CompanySettings, CuttingPlan, Customer, Finish, Installation, Material, Offcut, Page, Quote, QuotePayment,
  QuoteStatus, ServiceItem, User, UserRole
} from '../types';

/**
 * Cliente da API. A sessão fica em um cookie HttpOnly gerenciado pelo servidor:
 * o navegador nunca vê nem guarda o token (nada em localStorage).
 */
export class ApiError extends Error {
  constructor(message: string, public status: number, public fields?: Record<string, string>) {
    super(message);
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${endpoint}`, {
      credentials: 'same-origin',
      ...options,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers as Record<string, string> | undefined) }
    });
  } catch {
    throw new ApiError('Sem conexão com o servidor. Verifique sua internet e tente novamente.', 0);
  }

  const text = await response.text();
  let data: { error?: string; fields?: Record<string, string> } | undefined;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    /* resposta não-JSON */
  }

  if (response.status === 401 && !endpoint.startsWith('/auth/login')) {
    window.dispatchEvent(new CustomEvent('auth:expired'));
  }
  if (!response.ok) {
    throw new ApiError(data?.error || 'Ocorreu um erro na requisição.', response.status, data?.fields);
  }
  return data as unknown as T;
}

const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });
const qs = (params: Record<string, string | number | boolean | undefined | null>): string => {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return p.length ? `?${p.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&')}` : '';
};

/** Lê todas as páginas de uma coleção pequena (catálogos, clientes). */
async function fetchAll<T>(path: string, params: Record<string, string | number | boolean | undefined> = {}): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | null = null;
  let guard = 0;
  do {
    const page: Page<T> = await request<Page<T>>(`${path}${qs({ ...params, limit: 200, cursor })}`);
    out.push(...page.items);
    cursor = page.next_cursor;
  } while (cursor && guard++ < 50);
  return out;
}

export interface QuoteFilters {
  query?: string; customer_id?: string; status?: QuoteStatus; startDate?: string; endDate?: string;
  minValue?: number; maxValue?: number; limit?: number; cursor?: string | null;
}

export type FinanceOverview = {
  summary: { total_received: number; total_pending: number; total_overdue: number; count_received: number; count_pending: number; count_overdue: number };
  monthly: { month: string; expected: number; received: number }[];
  payments: (QuotePayment & { quote_number: string; customer_name: string; display_status: string })[];
  next_cursor: string | null;
};

export interface DashboardData {
  window_months: number;
  cards: {
    total_quotes: number; open_quotes: number; approved_quotes: number; rejected_quotes: number;
    total_quoted_value: number; open_value: number; approved_value: number; total_cost: number; estimated_profit: number;
    receivable_total: number; receivable_overdue: number;
  };
  charts: {
    monthly: { month: string; quotes: number; quoted: number; revenue: number; profit: number }[];
    top_materials: { name: string; count: number; area: number }[];
    top_services: { name: string; count: number }[];
  };
  recent_quotes: Quote[];
}

/** Resultado do cálculo feito pelo servidor (pré-visualização do orçamento). */
export interface QuotePreview {
  items: Quote['items'];
  total_area_m2: number;
  material_cost: number;
  finishing_cost: number;
  service_cost: number;
  freight_cost: number;
  total_cost: number;
  profit_amount: number;
  final_total: number;
  [extra: string]: unknown;
}

export interface ManagedUser extends User {
  active: boolean;
}

/** Baixa um CSV gerado pelo servidor (usa o cookie de sessão) e dispara o download no navegador. */
async function downloadCsv(endpoint: string): Promise<void> {
  if (import.meta.env.MODE === 'demo') throw new ApiError('Na demonstração o download de arquivos fica desativado (no site real o CSV é baixado normalmente).', 0);
  let response: Response;
  try {
    response = await fetch(`/api${endpoint}`, { credentials: 'same-origin' });
  } catch {
    throw new ApiError('Sem conexão com o servidor.', 0);
  }
  if (response.status === 401) window.dispatchEvent(new CustomEvent('auth:expired'));
  if (!response.ok) {
    let message = 'Não foi possível gerar o arquivo.';
    try { message = (await response.json()).error || message; } catch { /* corpo não-JSON */ }
    throw new ApiError(message, response.status);
  }
  const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') || '')?.[1] || 'exportacao.csv';
  const url = URL.createObjectURL(await response.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const api = {
  exportQuotesCsv: (f: { status?: QuoteStatus; startDate?: string; endDate?: string } = {}) => downloadCsv(`/quotes/export${qs({ ...f })}`),
  exportFinanceCsv: (f: { status?: string; from?: string; to?: string } = {}) => downloadCsv(`/finance/export${qs({ ...f })}`),

  // ---------------------------------------------------------------- autenticação
  login: (email: string, password: string) => request<{ user: User }>('/auth/login', { method: 'POST', ...json({ email, password }) }),
  logout: () => request<{ message: string }>('/auth/logout', { method: 'POST' }),
  getCurrentUser: () => request<{ user: User }>('/auth/me').then((r) => r.user),
  changePassword: (current_password: string, new_password: string) =>
    request<{ user: User }>('/auth/change-password', { method: 'POST', ...json({ current_password, new_password }) }),
  forgotPassword: (email: string) => request<{ message: string }>('/auth/forgot-password', { method: 'POST', ...json({ email }) }),
  resetPassword: (token: string, password: string) => request<{ message: string }>('/auth/reset-password', { method: 'POST', ...json({ token, password }) }),

  // ---------------------------------------------------------------- usuários (ADMIN)
  getUsers: () => request<ManagedUser[]>('/users'),
  createUser: (u: { name: string; email: string; role: UserRole; password: string }) => request<ManagedUser>('/users', { method: 'POST', ...json(u) }),
  updateUser: (id: string, patch: { name?: string; role?: UserRole; active?: boolean }) => request<ManagedUser>(`/users/${id}`, { method: 'PUT', ...json(patch) }),
  resetUserPassword: (id: string, password: string) => request<{ message: string }>(`/users/${id}/reset-password`, { method: 'POST', ...json({ password }) }),

  // ---------------------------------------------------------------- painel
  getDashboard: (months = 12) => request<DashboardData>(`/dashboard${qs({ months })}`),

  // ---------------------------------------------------------------- clientes
  getCustomers: (params?: { query?: string; city?: string; active?: boolean }) => fetchAll<Customer>('/customers', params),
  getCustomer: (id: string) => request<Customer & { quotes: Quote[]; stats: { total_quotes_count: number; approved_quotes_count: number; total_quoted: number; total_approved: number } }>(`/customers/${id}`),
  createCustomer: (c: Partial<Customer>) => request<Customer>('/customers', { method: 'POST', ...json(c) }),
  updateCustomer: (id: string, c: Partial<Customer>) => request<Customer>(`/customers/${id}`, { method: 'PUT', ...json(c) }),
  deleteCustomer: (id: string) => request<{ message: string }>(`/customers/${id}`, { method: 'DELETE' }),

  // ---------------------------------------------------------------- catálogos
  getMaterials: (activeOnly = false) => fetchAll<Material>('/materials', { active: activeOnly || undefined }),
  createMaterial: (m: Partial<Material>) => request<Material>('/materials', { method: 'POST', ...json(m) }),
  updateMaterial: (id: string, m: Partial<Material>) => request<Material>(`/materials/${id}`, { method: 'PUT', ...json(m) }),
  deleteMaterial: (id: string) => request<{ message: string }>(`/materials/${id}`, { method: 'DELETE' }),

  getFinishes: (activeOnly = false) => fetchAll<Finish>('/finishes', { active: activeOnly || undefined }),
  createFinish: (f: Partial<Finish>) => request<Finish>('/finishes', { method: 'POST', ...json(f) }),
  updateFinish: (id: string, f: Partial<Finish>) => request<Finish>(`/finishes/${id}`, { method: 'PUT', ...json(f) }),
  deleteFinish: (id: string) => request<{ message: string }>(`/finishes/${id}`, { method: 'DELETE' }),

  getServices: (activeOnly = false) => fetchAll<ServiceItem>('/services', { active: activeOnly || undefined }),
  createService: (s: Partial<ServiceItem>) => request<ServiceItem>('/services', { method: 'POST', ...json(s) }),
  updateService: (id: string, s: Partial<ServiceItem>) => request<ServiceItem>(`/services/${id}`, { method: 'PUT', ...json(s) }),
  deleteService: (id: string) => request<{ message: string }>(`/services/${id}`, { method: 'DELETE' }),

  // ---------------------------------------------------------------- orçamentos
  calculatePreview: (payload: unknown) => request<QuotePreview>('/quotes/calculate', { method: 'POST', ...json(payload) }),
  getQuotes: (f: QuoteFilters = {}) => request<Page<Quote>>(`/quotes${qs({ ...f })}`),
  getQuote: (id: string) => request<Quote>(`/quotes/${id}`),
  createQuote: (q: unknown) => request<Quote>('/quotes', { method: 'POST', ...json(q) }),
  updateQuote: (id: string, q: unknown) => request<Quote>(`/quotes/${id}`, { method: 'PUT', ...json(q) }),
  duplicateQuote: (id: string) => request<Quote>(`/quotes/${id}/duplicate`, { method: 'POST' }),
  updateQuoteStatus: (id: string, status: QuoteStatus) => request<Quote>(`/quotes/${id}/status`, { method: 'PATCH', ...json({ status }) }),
  deleteQuote: (id: string) => request<{ message: string }>(`/quotes/${id}`, { method: 'DELETE' }),

  // ---------------------------------------------------------------- plano de corte
  getCuttingPlan: (quoteId: string) => request<CuttingPlan | null>(`/quotes/${quoteId}/cutting-plan`),
  saveCuttingPlan: (quoteId: string, plan: Pick<CuttingPlan, 'config' | 'pieces' | 'sheet_count' | 'utilization'>) =>
    request<CuttingPlan>(`/quotes/${quoteId}/cutting-plan`, { method: 'PUT', ...json(plan) }),
  deleteCuttingPlan: (quoteId: string) => request<{ message: string }>(`/quotes/${quoteId}/cutting-plan`, { method: 'DELETE' }),
  getOffcuts: () => fetchAll<Offcut>('/offcuts'),
  createOffcut: (o: Omit<Offcut, 'id' | 'company_id' | 'created_at' | 'updated_at'>) => request<Offcut>('/offcuts', { method: 'POST', ...json(o) }),
  updateOffcut: (id: string, o: Partial<Offcut>) => request<Offcut>(`/offcuts/${id}`, { method: 'PUT', ...json(o) }),
  deleteOffcut: (id: string) => request<{ message: string }>(`/offcuts/${id}`, { method: 'DELETE' }),
  consumeOffcuts: (items: { id: string; qty: number }[]) => request<Offcut[]>('/offcuts/consume', { method: 'POST', ...json({ items }) }),
  getCuttingPlans: (params: { limit?: number; cursor?: string | null } = {}) => request<Page<CuttingPlan>>(`/cutting-plans${qs(params)}`),

  // ---------------------------------------------------------------- financeiro
  getFinance: (params: { status?: string; from?: string; to?: string; cursor?: string | null; limit?: number } = {}) =>
    request<FinanceOverview>(`/finance${qs(params)}`),
  updatePaymentStatus: (id: string, status: string, paidDate?: string) =>
    request<QuotePayment>(`/finance/payments/${id}/status`, { method: 'PATCH', ...json({ status, paid_date: paidDate }) }),

  // ---------------------------------------------------------------- instalações
  getInstallations: (status?: string) => fetchAll<Installation>('/installations', { status }),
  createInstallation: (inst: unknown) => request<Installation>('/installations', { method: 'POST', ...json(inst) }),
  updateInstallation: (id: string, inst: Partial<Installation>) => request<Installation>(`/installations/${id}`, { method: 'PUT', ...json(inst) }),

  // ---------------------------------------------------------------- configurações e auditoria
  getCompanySettings: () => request<{ company: Company; settings: CompanySettings }>('/settings'),
  updateCompanySettings: (payload: { company?: Partial<Company>; settings?: Partial<CompanySettings> }) =>
    request<{ company: Company; settings: CompanySettings }>('/settings', { method: 'PUT', ...json(payload) }),
  uploadLogo: (data_url: string) => request<{ company: Company }>('/settings/logo', { method: 'PUT', ...json({ data_url }) }),
  removeLogo: () => request<{ company: Company }>('/settings/logo', { method: 'DELETE' }),
  getAuditLogs: (params: { limit?: number; cursor?: string | null } = {}) => request<Page<AuditLog>>(`/audit-logs${qs(params)}`)
};
