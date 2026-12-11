/**
 * MODO DEMONSTRAÇÃO: um "servidor" em memória que atende as chamadas /api/* dentro do próprio navegador.
 * Usa o MESMO motor de cálculo e o MESMO cronograma de parcelas do backend real, mas os dados são fictícios
 * e somem ao recarregar a página. Nada aqui é incluído no build de produção (só com `vite build --mode demo`).
 */
import { calculateFullQuote } from '../../backend/services/quoteCalculator';
import { addDays, buildSchedule, defaultSchedule } from '../../backend/services/paymentSchedule';
import { ROLE_PERMISSIONS } from '../../backend/middleware/permissions';
import { toCsv } from '../../backend/services/csv';
import { localDateIso } from '../utils/formatters';
import type {
  AuditLog, Company, CompanySettings, Customer, Finish, Installation, Material, Quote, QuoteItem, QuotePayment,
  ServiceItem, User, UserRole
} from '../types';

type Json = Record<string, any>;
type DemoUser = User & { active: boolean };

const CO = 'demo';
let seq = 100;
const uid = (p: string) => `${p}-${(++seq).toString(36)}`;
const now = () => new Date().toISOString();
const today = () => localDateIso();

class HttpErr extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) { super(message); }
}

// ------------------------------------------------------------------ dados iniciais
const company: Company = {
  id: CO, name: 'Marmoraria Demonstração Ltda', trade_name: 'Marmoraria Demonstração', document: '12.345.678/0001-90',
  phone: '(21) 3000-0000', whatsapp: '(21) 99999-0000', email: 'contato@demonstracao.example', address: 'Rua das Pedras', number: '120',
  neighborhood: 'Centro', city: 'Rio de Janeiro', state: 'RJ', zip_code: '20000-000'
};
const settings: CompanySettings = {
  id: 'sett-demo', company_id: CO, pricing_method: 'MARGIN', default_profit_margin: 35, default_markup: 1.5, default_freight_type: 'FIXO',
  default_freight_value: 0, default_delivery_days: 'Até 10 dias úteis', default_validity_days: 15, default_payment_terms: 'Sinal de 50% e restante na entrega'
};
const users: DemoUser[] = [
  { id: 'u1', name: 'Gabrielly (Admin)', email: 'admin@demo.example', role: 'ADMIN', company_id: CO, active: true, last_login_at: now() },
  { id: 'u2', name: 'Marcos (Orçamentista)', email: 'orcamentos@demo.example', role: 'ORCAMENTISTA', company_id: CO, active: true },
  { id: 'u3', name: 'Paula (Vendedora)', email: 'vendas@demo.example', role: 'VENDEDOR', company_id: CO, active: true }
];
let session: DemoUser | null = users[0];

const customers: Customer[] = [
  ['Maria Silva', '(21) 98888-7777', 'Niterói'], ['Construtora Horizonte', '(21) 3555-1000', 'Rio de Janeiro'], ['João Pereira', '(21) 97777-1234', 'São Gonçalo'],
  ['Studio Arquitetura Lima', '(21) 96666-4321', 'Rio de Janeiro'], ['Ana Costa', '(24) 95555-0101', 'Petrópolis']
].map(([name, phone, city], i) => ({
  id: `cus-${i + 1}`, company_id: CO, name, phone, whatsapp: phone, email: `${name.split(' ')[0].toLowerCase()}@exemplo.com`, city, state: 'RJ',
  address: 'Rua Exemplo', number: String(10 + i), neighborhood: 'Centro', active: true, created_at: now()
}));
const materials: Material[] = [
  ['Granito Preto São Gabriel', 290], ['Granito Branco Siena', 240], ['Mármore Carrara', 520], ['Quartzito Taj Mahal', 780], ['Granito Verde Ubatuba', 210], ['Silestone Branco', 650]
].map(([name, p], i) => ({ id: `mat-${i + 1}`, company_id: CO, name: name as string, price_per_m2: p as number, active: true }));
const finishes: Finish[] = [
  ['Meia esquadria', 'POR_METRO', 45, 'm'], ['Reto simples', 'POR_METRO', 25, 'm'], ['Boleado', 'POR_METRO', 35, 'm'], ['Pingadeira', 'POR_METRO', 30, 'm'],
  ['Rodobanca 7 cm', 'POR_METRO', 40, 'm'], ['Polimento extra', 'POR_M2', 60, 'm²'], ['Frontão', 'POR_METRO', 38, 'm']
].map(([name, t, p, u], i) => ({ id: `fin-${i + 1}`, company_id: CO, name: name as string, pricing_type: t as Finish['pricing_type'], price: p as number, unit: u as string, active: true }));
const services: ServiceItem[] = [
  ['Recorte de cuba', 'POR_UNIDADE', 80, 'un'], ['Furo de torneira', 'POR_UNIDADE', 35, 'un'], ['Recorte de cooktop', 'POR_UNIDADE', 120, 'un'],
  ['Colagem de saia', 'POR_METRO', 50, 'm'], ['Instalação técnica', 'FIXO', 250, 'un']
].map(([name, t, p, u], i) => ({ id: `svc-${i + 1}`, company_id: CO, name: name as string, pricing_type: t as ServiceItem['pricing_type'], price: p as number, unit: u as string, active: true }));

const quotes: Quote[] = [];
const payments: (QuotePayment & { id: string; quote_id: string })[] = [];
const installations: Installation[] = [];
const history: { quote_id: string; action: string; user_name: string; summary: string; created_at: string; id: string }[] = [];
const audit: AuditLog[] = [];

const logAudit = (action: string, entity: string, entityId?: string, extra: Json = {}) =>
  audit.unshift({ id: uid('aud'), company_id: CO, user_id: session?.id, user_name: session?.name, action, entity, entity_id: entityId, created_at: now(), ...extra });
const logHistory = (quote_id: string, action: string, summary: string) =>
  history.push({ id: uid('his'), quote_id, action, summary, user_name: session?.name || 'Sistema', created_at: now() });

// ------------------------------------------------------------------ regras (mesmo motor do servidor)
function resolveItems(raw: Json[], requireMaterial: boolean) {
  return raw.map((it, idx) => {
    const label = it.description || `peça ${idx + 1}`;
    const material = materials.find((m) => m.id === it.material_id);
    if (requireMaterial && !material) throw new HttpErr(400, `Material não encontrado para a peça "${label}".`);
    const fin = (it.finishes || []).map((f: Json) => {
      const c = finishes.find((x) => x.id === f.finish_id);
      if (!c) throw new HttpErr(400, `Acabamento não encontrado na peça "${label}".`);
      return { finish_id: c.id, name: c.name, pricing_type: c.pricing_type, unit: c.unit, price: f.price > 0 ? f.price : c.price, quantity: f.quantity ?? (c.pricing_type === 'POR_METRO' ? 0 : 1), total: 0 };
    });
    const srv = (it.services || []).map((s: Json) => {
      const c = services.find((x) => x.id === s.service_id);
      if (!c) throw new HttpErr(400, `Serviço não encontrado na peça "${label}".`);
      return { service_id: c.id, name: c.name, pricing_type: c.pricing_type, unit: c.unit, price: s.price > 0 ? s.price : c.price, quantity: s.quantity ?? (c.pricing_type === 'POR_METRO' ? 0 : 1), total: 0 };
    });
    return {
      id: it.id, material_id: it.material_id || '', material_name: material?.name, description: it.description || '', quantity: it.quantity ?? 1,
      length_cm: it.length_cm ?? 0, width_cm: it.width_cm ?? 0, thickness_cm: it.thickness_cm,
      material_price_per_m2: it.material_price_per_m2 > 0 ? it.material_price_per_m2 : (material?.price_per_m2 ?? 0),
      manual_material_cost: it.manual_material_cost ?? null, finishes: fin, services: srv,
      cutting_cost: it.cutting_cost, installation_cost: it.installation_cost, labor_cost: it.labor_cost, other_cost: it.other_cost, notes: it.notes
    };
  });
}

function pricing(input: Json, base?: Quote) {
  const method = input.pricing_method ?? base?.pricing_method ?? settings.pricing_method ?? 'MARGIN';
  return {
    pricing_method: method,
    profit_margin: input.profit_margin ?? base?.profit_margin ?? settings.default_profit_margin ?? 35,
    markup_factor: input.markup_factor ?? base?.markup_factor ?? settings.default_markup ?? 1.5,
    freight_mode: input.freight_mode ?? base?.freight_mode ?? 'FIXO',
    freight_cost: input.freight_cost ?? base?.freight_cost ?? 0,
    freight_distance_km: input.freight_distance_km ?? base?.freight_distance_km ?? 0,
    freight_rate_per_km: input.freight_rate_per_km ?? base?.freight_rate_per_km ?? 0,
    freight_distribution: input.freight_distribution ?? base?.freight_distribution ?? 'GLOBAL',
    labor_cost_global: input.labor_cost_global ?? base?.labor_cost_global ?? 0,
    other_cost_global: input.other_cost_global ?? base?.other_cost_global ?? 0
  };
}

const view = (q: Quote): Quote => ({
  ...q,
  customer: customers.find((c) => c.id === q.customer_id),
  company,
  payments: payments.filter((p) => p.quote_id === q.id).sort((a, b) => a.due_date.localeCompare(b.due_date)),
  installation: installations.find((i) => i.quote_id === q.id) ?? null,
  history: history.filter((h) => h.quote_id === q.id).sort((a, b) => b.created_at.localeCompare(a.created_at)) as Quote['history']
});
const summary = (q: Quote): Quote => {
  const { items, ...rest } = view(q);
  return { ...rest, items: [], items_count: items.length };
};

function nextNumber(): string {
  const y = new Date().getFullYear();
  const n = quotes.filter((q) => q.quote_number.startsWith(`ORC-${y}-`)).length + 1;
  return `ORC-${y}-${String(n).padStart(3, '0')}`;
}

function makeQuote(input: Json, existing?: Quote): Quote {
  const customer = customers.find((c) => c.id === (input.customer_id ?? existing?.customer_id));
  if (!customer) throw new HttpErr(400, 'Cliente selecionado não foi encontrado.');
  const rawItems: Json[] = input.items ?? existing?.items ?? [];
  if (!rawItems.length) throw new HttpErr(400, 'O orçamento deve ter ao menos uma peça.');
  rawItems.forEach((it, i) => {
    if (!(Number(it.length_cm) > 0) || !(Number(it.width_cm) > 0)) throw new HttpErr(400, `Informe comprimento e largura da peça ${i + 1}.`);
  });
  const pr = pricing(input, existing);
  const calc = calculateFullQuote({ items: resolveItems(rawItems, true) as never, ...pr } as never);
  const id = existing?.id ?? uid('q');
  const issue = existing?.issue_date ?? input.issue_date ?? today();
  const q: Quote = {
    ...(existing ?? {}), id, company_id: CO, customer_id: customer.id, quote_number: existing?.quote_number ?? nextNumber(),
    status: input.status ?? existing?.status ?? 'RASCUNHO', issue_date: issue,
    expiration_date: input.expiration_date ?? existing?.expiration_date ?? addDays(issue, settings.default_validity_days ?? 15),
    delivery_deadline: input.delivery_deadline ?? existing?.delivery_deadline ?? settings.default_delivery_days ?? '',
    payment_terms: input.payment_terms ?? existing?.payment_terms ?? settings.default_payment_terms ?? '',
    pricing_method: pr.pricing_method, profit_margin: pr.profit_margin, markup_factor: pr.markup_factor,
    subtotal: calc.subtotal, material_cost: calc.material_cost, finishing_cost: calc.finishing_cost, service_cost: calc.service_cost, labor_cost: calc.labor_cost,
    freight_mode: calc.freight_mode, freight_cost: calc.freight_cost, freight_distance_km: pr.freight_distance_km, freight_rate_per_km: pr.freight_rate_per_km,
    freight_distribution: calc.freight_distribution, other_cost: calc.other_cost, total_cost: calc.total_cost, profit_amount: calc.profit_amount, final_total: calc.final_total,
    installation_included: input.installation_included ?? existing?.installation_included ?? false, notes: input.notes ?? existing?.notes ?? '',
    created_by: existing?.created_by ?? session?.id ?? 'u1', created_by_name: existing?.created_by_name ?? session?.name,
    items: calc.items.map((it: Json) => ({ ...it, id: it.id || uid('qi'), quote_id: id })) as unknown as QuoteItem[],
    payments: [], version: (existing?.version ?? 0) + 1, labor_cost_global: calc.labor_cost_global, other_cost_global: calc.other_cost_global,
    created_at: existing?.created_at ?? now(), updated_at: now()
  } as Quote;
  return q;
}

function syncPayments(q: Quote, input: Json) {
  const prev = payments.filter((p) => p.quote_id === q.id);
  const schedule = input.payments?.length ? buildSchedule(q.final_total, input.payments) : prev.length && !input.items ? null : (prev.some((p) => p.status === 'PAGO') ? null : defaultSchedule(q.final_total, q.issue_date));
  if (!schedule) return;
  for (let i = payments.length - 1; i >= 0; i--) if (payments[i].quote_id === q.id && payments[i].status !== 'PAGO') payments.splice(i, 1);
  const paidIds = new Set(payments.filter((p) => p.quote_id === q.id).map((p) => p.id));
  for (const s of schedule) {
    if (s.id && paidIds.has(s.id)) continue;
    payments.push({ id: uid('pay'), quote_id: q.id, quote_number: q.quote_number, customer_name: customers.find((c) => c.id === q.customer_id)?.name, description: s.description, percentage: s.percentage, amount: s.amount, due_date: s.due_date, paid_date: null, status: 'PENDENTE' });
  }
}

const displayStatus = (p: QuotePayment) => (p.status === 'PENDENTE' && p.due_date < today() ? 'ATRASADO' : p.status);

// ------------------------------------------------------------------ dados de exemplo (gerados pelo próprio motor)
function seed() {
  const specs: [number, string, number, number, string, string, number, number, number][] = [
    // [dias atrás, cliente, material, finish, status, descrição, comp, larg, qtd]
    [200, 'cus-1', 1, 1, 'CONCLUIDO', 'Bancada de cozinha', 220, 62, 1],
    [150, 'cus-2', 2, 2, 'CONCLUIDO', 'Soleiras e peitoris', 92, 15, 12],
    [110, 'cus-3', 3, 1, 'APROVADO', 'Lavabo em Carrara', 120, 55, 1],
    [75, 'cus-4', 4, 3, 'APROVADO', 'Ilha gourmet', 280, 100, 1],
    [45, 'cus-5', 5, 2, 'APROVADO', 'Pia e tampo', 160, 60, 2],
    [30, 'cus-1', 6, 1, 'ENVIADO', 'Bancada de banheiro', 140, 55, 2],
    [18, 'cus-2', 1, 4, 'EM_ANALISE', 'Escada em granito', 120, 30, 14],
    [9, 'cus-3', 2, 5, 'RECUSADO', 'Mesa de jantar', 200, 90, 1],
    [3, 'cus-4', 3, 1, 'RASCUNHO', 'Nicho de banheiro', 60, 40, 3]
  ];
  specs.forEach(([ago, cus, mat, fin, status, desc, l, w, qty]) => {
    const issue = localDateIso(-ago);
    const q = makeQuote({
      customer_id: cus, issue_date: issue, status, installation_included: status === 'APROVADO' || status === 'CONCLUIDO',
      items: [{ material_id: `mat-${mat}`, description: desc, quantity: qty, length_cm: l, width_cm: w, thickness_cm: 2, finishes: [{ finish_id: `fin-${fin}` }], services: [{ service_id: 'svc-1', quantity: 1 }] }]
    });
    quotes.push(q);
    syncPayments(q, {});
    logHistory(q.id, 'CRIACAO', `Orçamento criado ${q.quote_number}`);
    const ps = payments.filter((p) => p.quote_id === q.id);
    if (status === 'CONCLUIDO') ps.forEach((p) => { p.status = 'PAGO'; p.paid_date = p.due_date; });
    if (status === 'APROVADO' && ps[0]) { ps[0].status = 'PAGO'; ps[0].paid_date = ps[0].due_date; }
  });
  const approved = quotes.filter((q) => q.status === 'APROVADO').slice(0, 2);
  approved.forEach((q, i) => installations.push({
    id: uid('ins'), quote_id: q.id, quote_number: q.quote_number, customer_name: customers.find((c) => c.id === q.customer_id)?.name,
    scheduled_date: localDateIso(3 + i * 5), scheduled_time: '09:00', address: 'Endereço do cliente', responsible_team: 'Equipe A', status: 'AGENDADA', notes: '', created_at: now()
  }));
  logAudit('LOGIN', 'auth', 'u1');
  logAudit('CRIACAO_ORCAMENTO', 'quotes', quotes[0].id, { new_data: { quote_number: quotes[0].quote_number } });
}
seed();

// ------------------------------------------------------------------ rotas
const page = <T,>(items: T[]) => ({ items, next_cursor: null });
const matches = (text: string | undefined, q?: string) => !q || (text || '').toLowerCase().includes(q.toLowerCase());
const publicUser = (u: DemoUser): User => ({ ...u, permissions: [...ROLE_PERMISSIONS[u.role as UserRole]] });
const need = (perm: string) => {
  if (!session) throw new HttpErr(401, 'Sessão expirada. Entre novamente.');
  if (perm && !(ROLE_PERMISSIONS[session.role] as ReadonlySet<string>).has(perm)) throw new HttpErr(403, 'Seu perfil não tem permissão para realizar esta ação.');
};
const crud = <T extends { id: string }>(list: T[], prefix: string, label: string, perms: { read: string; write: string; del: string }, extra?: (item: T) => void) => ({
  list: (qp: URLSearchParams) => { need(perms.read); return page(list.filter((x) => matches((x as Json).name, qp.get('query') || undefined) && (qp.get('active') !== 'true' || (x as Json).active))); },
  create: (b: Json) => {
    need(perms.write);
    if (!String(b.name || '').trim()) throw new HttpErr(400, 'Informe o nome.', { name: 'Informe o nome.' });
    const item = { active: true, ...b, id: uid(prefix), company_id: CO, created_at: now() } as unknown as T; list.push(item); extra?.(item);
    logAudit(`CRIACAO_${label}`, label.toLowerCase(), item.id); return item;
  },
  update: (id: string, b: Json) => {
    need(perms.write); const i = list.findIndex((x) => x.id === id); if (i < 0) throw new HttpErr(404, 'Registro não encontrado.');
    list[i] = { ...list[i], ...b, id } as T; return list[i];
  },
  remove: (id: string) => {
    need(perms.del); const i = list.findIndex((x) => x.id === id); if (i < 0) throw new HttpErr(404, 'Registro não encontrado.');
    list.splice(i, 1); return { message: 'Excluído com sucesso.' };
  }
});
const cust = crud(customers, 'cus', 'CLIENTE', { read: 'customers:read', write: 'customers:write', del: 'customers:delete' });
const mats = crud(materials, 'mat', 'MATERIAL', { read: 'catalog:read', write: 'catalog:write', del: 'catalog:delete' });
const fins = crud(finishes, 'fin', 'ACABAMENTO', { read: 'catalog:read', write: 'catalog:write', del: 'catalog:delete' });
const srvs = crud(services, 'svc', 'SERVICO', { read: 'catalog:read', write: 'catalog:write', del: 'catalog:delete' });

function dashboard(months: number) {
  need('dashboard:read');
  const live = quotes.filter((q) => q.status !== 'CANCELADO');
  const approved = quotes.filter((q) => q.status === 'APROVADO' || q.status === 'CONCLUIDO');
  const open = quotes.filter((q) => ['RASCUNHO', 'ENVIADO', 'EM_ANALISE'].includes(q.status));
  const sum = (l: Quote[], k: keyof Quote) => Math.round(l.reduce((a, q) => a + Number(q[k] || 0), 0) * 100) / 100;
  const pend = payments.filter((p) => p.status !== 'PAGO');
  const monthsList: string[] = [];
  const d = new Date(); d.setDate(1);
  for (let i = months - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); monthsList.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); }
  const monthly = monthsList.map((m) => {
    const inM = live.filter((q) => q.issue_date.startsWith(m)); const ap = inM.filter((q) => approved.includes(q));
    return { month: m, quotes: inM.length, quoted: sum(inM, 'final_total'), revenue: sum(ap, 'final_total'), profit: sum(ap, 'profit_amount') };
  });
  const top = (key: 'material' | 'service') => {
    const acc = new Map<string, { name: string; count: number; area: number }>();
    approved.forEach((q) => q.items.forEach((it) => {
      const names = key === 'material' ? [it.material_name || ''] : it.services.map((s) => s.name);
      names.forEach((n) => { const e = acc.get(n) || { name: n, count: 0, area: 0 }; e.count += 1; e.area += it.total_area_m2; acc.set(n, e); });
    }));
    return [...acc.values()].sort((a, b) => b.count - a.count).slice(0, 5).map((e) => ({ ...e, area: Math.round(e.area * 100) / 100 }));
  };
  return {
    window_months: months,
    cards: {
      total_quotes: live.length, open_quotes: open.length, approved_quotes: approved.length, rejected_quotes: quotes.filter((q) => q.status === 'RECUSADO').length,
      total_quoted_value: sum(live, 'final_total'), open_value: sum(open, 'final_total'), approved_value: sum(approved, 'final_total'), total_cost: sum(approved, 'total_cost'),
      estimated_profit: sum(approved, 'profit_amount'),
      receivable_total: Math.round(pend.reduce((a, p) => a + p.amount, 0) * 100) / 100,
      receivable_overdue: Math.round(pend.filter((p) => displayStatus(p) === 'ATRASADO').reduce((a, p) => a + p.amount, 0) * 100) / 100
    },
    charts: { monthly, top_materials: top('material'), top_services: top('service').map(({ name, count }) => ({ name, count })) },
    recent_quotes: [...quotes].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.issue_date.localeCompare(a.issue_date)).slice(0, 5).map(summary)
  };
}

function financeRows(qp: URLSearchParams) {
  need('finance:read');
  const st = qp.get('status'), from = qp.get('from'), to = qp.get('to');
  return payments
    .map((p) => ({ ...p, display_status: displayStatus(p) }))
    .filter((p) => (!st || p.display_status === st) && (!from || p.due_date >= from) && (!to || p.due_date <= to))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}

function route(method: string, path: string, qp: URLSearchParams, b: Json): unknown {
  let m: RegExpMatchArray | null;
  // auth
  if (path === '/auth/login') {
    if (!b.email || !b.password) throw new HttpErr(400, 'Informe e-mail e senha.');
    session = users.find((u) => u.email === String(b.email).toLowerCase() && u.active) ?? users[0];
    logAudit('LOGIN', 'auth', session.id); return { user: publicUser(session) };
  }
  if (path === '/auth/logout') { session = null; return { message: 'Sessão encerrada.' }; }
  if (path === '/auth/me') { if (!session) throw new HttpErr(401, 'Não autenticado.'); return { user: publicUser(session) }; }
  if (path === '/auth/change-password') { need(''); return { user: publicUser(session!) }; }
  if (path === '/auth/forgot-password') return { message: 'Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.' };
  if (path === '/auth/reset-password') return { message: 'Senha redefinida.' };
  // users
  if (path === '/users' && method === 'GET') { need('users:manage'); return users; }
  if (path === '/users' && method === 'POST') { need('users:manage'); const u: DemoUser = { id: uid('u'), name: b.name, email: b.email, role: b.role, company_id: CO, active: true }; users.push(u); return u; }
  if ((m = path.match(/^\/users\/([^/]+)\/reset-password$/))) { need('users:manage'); return { message: 'Senha redefinida.' }; }
  if ((m = path.match(/^\/users\/([^/]+)$/)) && method === 'PUT') { need('users:manage'); const u = users.find((x) => x.id === m![1]); if (!u) throw new HttpErr(404, 'Usuário não encontrado.'); Object.assign(u, b); return u; }
  if (path === '/dashboard') return dashboard(Number(qp.get('months') || 12));
  // catálogos
  for (const [base, c] of [['/customers', cust], ['/materials', mats], ['/finishes', fins], ['/services', srvs]] as const) {
    if (path === base && method === 'GET') return c.list(qp);
    if (path === base && method === 'POST') return c.create(b);
    if ((m = path.match(new RegExp(`^${base}/([^/]+)$`)))) {
      if (method === 'PUT') return c.update(m[1], b);
      if (method === 'DELETE') return c.remove(m[1]);
      if (method === 'GET' && base === '/customers') {
        need('customers:read'); const cu = customers.find((x) => x.id === m![1]); if (!cu) throw new HttpErr(404, 'Cliente não encontrado.');
        const qs = quotes.filter((q) => q.customer_id === cu.id); const ap = qs.filter((q) => q.status === 'APROVADO' || q.status === 'CONCLUIDO');
        return { ...cu, quotes: qs.map(summary), stats: { total_quotes_count: qs.length, approved_quotes_count: ap.length, total_quoted: qs.reduce((a, q) => a + q.final_total, 0), total_approved: ap.reduce((a, q) => a + q.final_total, 0) } };
      }
    }
  }
  // orçamentos
  if (path === '/quotes/calculate') {
    need('quotes:read');
    return calculateFullQuote({ items: resolveItems(b.items || [], false) as never, ...pricing(b) } as never);
  }
  if (path === '/quotes/export') {
    need('quotes:read');
    return { csvBody: toCsv(['Número', 'Cliente', 'Emissão', 'Status', 'Total'], quotes.map((q) => [q.quote_number, customers.find((c) => c.id === q.customer_id)?.name, q.issue_date, q.status, q.final_total])), filename: `orcamentos-${today()}.csv` };
  }
  if (path === '/quotes' && method === 'GET') {
    need('quotes:read');
    const query = qp.get('query') || '';
    return page(quotes.filter((q) => {
      const cn = customers.find((c) => c.id === q.customer_id)?.name;
      return (matches(q.quote_number, query) || matches(cn, query)) && (!qp.get('status') || q.status === qp.get('status')) && (!qp.get('customer_id') || q.customer_id === qp.get('customer_id'))
        && (!qp.get('startDate') || q.issue_date >= qp.get('startDate')!) && (!qp.get('endDate') || q.issue_date <= qp.get('endDate')!)
        && (!qp.get('minValue') || q.final_total >= Number(qp.get('minValue'))) && (!qp.get('maxValue') || q.final_total <= Number(qp.get('maxValue')));
    }).sort((x, y) => y.issue_date.localeCompare(x.issue_date) || y.quote_number.localeCompare(x.quote_number)).map(summary));
  }
  if (path === '/quotes' && method === 'POST') {
    need('quotes:write');
    const q = makeQuote(b); quotes.push(q); syncPayments(q, b);
    if (q.installation_included) installations.push({ id: uid('ins'), quote_id: q.id, quote_number: q.quote_number, customer_name: customers.find((c) => c.id === q.customer_id)?.name, scheduled_date: b.installation_details?.scheduled_date || addDays(today(), 15), scheduled_time: b.installation_details?.scheduled_time, address: b.installation_details?.address || '', responsible_team: b.installation_details?.responsible_team, status: 'AGENDADA', notes: b.installation_details?.notes, created_at: now() });
    logHistory(q.id, 'CRIACAO', `Orçamento criado ${q.quote_number} (R$ ${q.final_total.toFixed(2)})`); logAudit('CRIACAO_ORCAMENTO', 'quotes', q.id, { new_data: { quote_number: q.quote_number } });
    return view(q);
  }
  if ((m = path.match(/^\/quotes\/([^/]+)\/duplicate$/))) {
    need('quotes:write'); const o = quotes.find((x) => x.id === m![1]); if (!o) throw new HttpErr(404, 'Orçamento não encontrado.');
    const q = makeQuote({ ...o, id: undefined, status: 'RASCUNHO', issue_date: today(), expiration_date: undefined, notes: `${o.notes || ''} [Duplicado de ${o.quote_number}]`.trim(), installation_included: false, items: o.items.map((i) => ({ ...i, id: undefined })) });
    quotes.push(q); syncPayments(q, {}); logHistory(q.id, 'DUPLICACAO', `Duplicado de ${o.quote_number}`); return view(q);
  }
  if ((m = path.match(/^\/quotes\/([^/]+)\/status$/))) {
    need('quotes:status'); const q = quotes.find((x) => x.id === m![1]); if (!q) throw new HttpErr(404, 'Orçamento não encontrado.');
    const old = q.status; q.status = b.status; q.version = (q.version || 1) + 1; q.updated_at = now();
    logHistory(q.id, 'STATUS', `Status alterado de ${old} para ${b.status}`); logAudit('STATUS_ORCAMENTO', 'quotes', q.id); return view(q);
  }
  if ((m = path.match(/^\/quotes\/([^/]+)$/))) {
    const i = quotes.findIndex((x) => x.id === m![1]);
    if (i < 0) throw new HttpErr(404, 'Orçamento não encontrado.');
    if (method === 'GET') { need('quotes:read'); return view(quotes[i]); }
    if (method === 'PUT') {
      need('quotes:write');
      if (b.version && b.version !== quotes[i].version) throw new HttpErr(409, 'Este orçamento foi alterado por outra pessoa. Recarregue e tente novamente.');
      const q = makeQuote(b, quotes[i]); quotes[i] = q; syncPayments(q, b);
      logHistory(q.id, 'EDICAO', `Orçamento editado (R$ ${q.final_total.toFixed(2)})`); logAudit('EDICAO_ORCAMENTO', 'quotes', q.id); return view(q);
    }
    if (method === 'DELETE') {
      need('quotes:delete');
      if (payments.some((p) => p.quote_id === quotes[i].id && p.status === 'PAGO')) throw new HttpErr(409, 'Este orçamento possui pagamentos recebidos e não pode ser excluído. Altere o status para Cancelado.');
      const id = quotes[i].id; quotes.splice(i, 1);
      for (let k = payments.length - 1; k >= 0; k--) if (payments[k].quote_id === id) payments.splice(k, 1);
      logAudit('EXCLUSAO_ORCAMENTO', 'quotes', id); return { message: 'Orçamento excluído.' };
    }
  }
  // financeiro
  if (path === '/finance/export') return { csvBody: toCsv(['Orçamento', 'Cliente', 'Vencimento', 'Valor', 'Status'], financeRows(qp).map((p) => [p.quote_number, p.customer_name, p.due_date, p.amount, p.display_status])), filename: `financeiro-${today()}.csv` };
  if (path === '/finance') {
    const rows = financeRows(qp); const all = payments.map((p) => ({ ...p, ds: displayStatus(p) }));
    const sum = (s: string) => Math.round(all.filter((p) => p.ds === s).reduce((a, p) => a + p.amount, 0) * 100) / 100;
    const months = new Map<string, { month: string; expected: number; received: number }>();
    all.forEach((p) => {
      const mo = p.due_date.slice(0, 7); const e = months.get(mo) || { month: mo, expected: 0, received: 0 }; e.expected += p.amount; months.set(mo, e);
      if (p.status === 'PAGO' && p.paid_date) { const rm = p.paid_date.slice(0, 7); const r = months.get(rm) || { month: rm, expected: 0, received: 0 }; r.received += p.amount; months.set(rm, r); }
    });
    return {
      summary: { total_received: sum('PAGO'), total_pending: sum('PENDENTE'), total_overdue: sum('ATRASADO'), count_received: all.filter((p) => p.ds === 'PAGO').length, count_pending: all.filter((p) => p.ds === 'PENDENTE').length, count_overdue: all.filter((p) => p.ds === 'ATRASADO').length },
      monthly: [...months.values()].sort((x, y) => x.month.localeCompare(y.month)), payments: rows, next_cursor: null
    };
  }
  if ((m = path.match(/^\/finance\/payments\/([^/]+)\/status$/))) {
    need('payments:write'); const p = payments.find((x) => x.id === m![1]); if (!p) throw new HttpErr(404, 'Pagamento não encontrado.');
    p.status = b.status; p.paid_date = b.status === 'PAGO' ? (b.paid_date || today()) : null;
    logHistory(p.quote_id, 'PAGAMENTO', `Parcela "${p.description}" marcada como ${b.status}`); logAudit('PAGAMENTO_ALTERADO', 'payments', p.id); return p;
  }
  // instalações
  if (path === '/installations' && method === 'GET') { need('installations:read'); return page(installations.filter((i) => !qp.get('status') || i.status === qp.get('status'))); }
  if (path === '/installations' && method === 'POST') {
    need('installations:write'); const q = quotes.find((x) => x.id === b.quote_id); if (!q) throw new HttpErr(400, 'Orçamento não encontrado.');
    const i = { ...b, id: uid('ins'), quote_number: q.quote_number, customer_name: customers.find((c) => c.id === q.customer_id)?.name, status: b.status || 'AGENDADA', created_at: now() } as Installation; installations.push(i); return i;
  }
  if ((m = path.match(/^\/installations\/([^/]+)$/)) && method === 'PUT') {
    need('installations:write'); const i = installations.find((x) => x.id === m![1]); if (!i) throw new HttpErr(404, 'Instalação não encontrada.'); Object.assign(i, b); return i;
  }
  // configurações
  if (path === '/settings/logo') {
    if (method === 'PUT') { need('settings:write'); company.logo = b.data_url; logAudit('LOGOTIPO_ALTERADO', 'settings', CO); return { company }; }
    if (method === 'DELETE') { need('settings:write'); company.logo = ''; return { company }; }
  }
  if (path === '/settings' && method === 'GET') { need('settings:read'); return { company, settings }; }
  if (path === '/settings' && method === 'PUT') {
    need('settings:write'); Object.assign(company, b.company || {}); Object.assign(settings, b.settings || {}); logAudit('CONFIGURACOES_ALTERADAS', 'settings', CO); return { company, settings };
  }
  // plano de corte e sobras (demonstração: ficam só na memória do navegador)
  if (path === '/offcuts' && method === 'GET') { need('quotes:read'); return { items: demoOffcuts }; }
  if (path === '/offcuts' && method === 'POST') {
    need('quotes:write'); const o = { id: uid('off'), qty: 1, ...b, created_at: new Date().toISOString() }; demoOffcuts.push(o); return o;
  }
  if (path === '/offcuts/consume' && method === 'POST') {
    need('quotes:write');
    return ((b.items || []) as { id: string; qty: number }[]).map((it) => {
      const o = demoOffcuts.find((x) => x.id === it.id); if (!o) throw new HttpErr(404, 'Sobra não encontrada.');
      o.qty = Math.max(0, Number(o.qty) - it.qty); return o;
    });
  }
  if ((m = path.match(/^\/offcuts\/([^/]+)$/))) {
    need('quotes:write'); const i = demoOffcuts.findIndex((x) => x.id === m![1]); if (i < 0) throw new HttpErr(404, 'Sobra não encontrada.');
    if (method === 'PUT') { Object.assign(demoOffcuts[i], b); return demoOffcuts[i]; }
    if (method === 'DELETE') { demoOffcuts.splice(i, 1); return { message: 'Sobra excluída.' }; }
  }
  if (path === '/cutting-plans' && method === 'GET') { need('quotes:read'); return { items: [...demoPlans.values()] }; }
  if ((m = path.match(/^\/quotes\/([^/]+)\/cutting-plan$/))) {
    const q = quotes.find((x) => x.id === m![1]);
    if (method === 'GET') { need('quotes:read'); return demoPlans.get(m[1]) ?? null; }
    need('quotes:write'); if (!q) throw new HttpErr(404, 'Orçamento não encontrado.');
    if (method === 'PUT') {
      const plan = { ...b, quote_id: q.id, quote_number: q.quote_number, customer_id: q.customer_id, created_at: demoPlans.get(q.id)?.created_at ?? new Date().toISOString(), updated_at: new Date().toISOString() };
      demoPlans.set(q.id, plan); return plan;
    }
    if (method === 'DELETE') { demoPlans.delete(q.id); return { message: 'Plano excluído.' }; }
  }
  if (path === '/audit-logs') { need('audit:read'); return page(audit.slice(0, 200)); }
  throw new HttpErr(404, `Rota não encontrada: ${method} ${path}`);
}

const demoOffcuts: Record<string, any>[] = [];
const demoPlans = new Map<string, Record<string, any>>();

export function installMockServer() {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.href);
    if (!url.pathname.startsWith('/api/')) return realFetch(input, init);
    await new Promise((r) => setTimeout(r, 60));
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    try {
      const body = init.body ? JSON.parse(String(init.body)) : {};
      const out = route((init.method || 'GET').toUpperCase(), url.pathname.slice(4), url.searchParams, body) as Json;
      if (out && typeof out === 'object' && 'csvBody' in out) return new Response(out.csvBody, { status: 200, headers: { 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="${out.filename}"` } });
      return json(200, out ?? {});
    } catch (err) {
      if (err instanceof HttpErr) return json(err.status, { error: err.message, fields: err.fields });
      console.error('[demo]', err);
      return json(500, { error: (err as Error).message });
    }
  };
}
