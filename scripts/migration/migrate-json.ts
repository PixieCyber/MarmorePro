/**
 * Migração dos dados legados (data/marmoraria_db.json) para o DynamoDB.
 *
 *  • Valida cada registro (Zod) e confere relacionamentos (cliente, material, orçamento).
 *  • Preserva identificadores, relacionamentos e datas originais.
 *  • IDEMPOTENTE: usa gravações condicionais (attribute_not_exists). Reexecutar nunca duplica
 *    nem sobrescreve dados que já existam – registros presentes são contados como "já existentes".
 *  • Não altera nem apaga o arquivo JSON original.
 *  • Gera relatório (JSON) com importados, ignorados e erros.
 *
 * Uso:
 *   npm run db:migrate -- --dry-run                 (apenas valida e mostra o relatório)
 *   npm run db:migrate                              (grava no DynamoDB configurado em .env)
 *   npm run db:migrate -- --file data/outro.json --report relatorio.json
 */
import bcrypt from 'bcryptjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { auditPK } from '../../backend/database/keys.js';
import { isConditionFailure, putItem, transactWrite, TxOp } from '../../backend/database/ops.js';
import { CustomersRepository, FinishesRepository, MaterialsRepository, ServicesRepository } from '../../backend/repositories/catalogRepositories.js';
import { CompaniesRepository, SettingsRepository } from '../../backend/repositories/companyRepositories.js';
import { InstallationsRepository } from '../../backend/repositories/installationsRepository.js';
import { PaymentsRepository } from '../../backend/repositories/paymentsRepository.js';
import { QuotesRepository, type QuoteCore } from '../../backend/repositories/quotesRepository.js';
import { UsersRepository } from '../../backend/repositories/usersRepository.js';
import { calculateFullQuote } from '../../backend/services/quoteCalculator.js';
import type { Company, CompanySettings, Customer, Finish, Installation, Material, QuoteItem, QuotePayment, ServiceItem, User } from '../../backend/types/index.js';
import { z } from 'zod';
import * as L from './legacySchema.js';

export type EntityName = 'companies' | 'users' | 'customers' | 'materials' | 'finishes' | 'services' | 'settings' | 'quotes' | 'payments' | 'installations' | 'audit_logs';

export interface EntityReport { lidos: number; importados: number; ja_existentes: number; invalidos: number }
export interface MigrationReport {
  iniciado_em: string;
  concluido_em?: string;
  modo: 'dry-run' | 'gravacao';
  origem: string;
  resumo: Record<EntityName, EntityReport>;
  erros: { entidade: EntityName; id?: string; mensagem: string }[];
  avisos: { entidade: EntityName; id?: string; mensagem: string }[];
}

const ENTITIES: EntityName[] = ['companies', 'users', 'customers', 'materials', 'finishes', 'services', 'settings', 'quotes', 'payments', 'installations', 'audit_logs'];

export async function migrateJson(raw: unknown, opts: { dryRun?: boolean; origin?: string } = {}): Promise<MigrationReport> {
  const dry = Boolean(opts.dryRun);
  const report: MigrationReport = {
    iniciado_em: new Date().toISOString(),
    modo: dry ? 'dry-run' : 'gravacao',
    origem: opts.origin || '(memória)',
    resumo: Object.fromEntries(ENTITIES.map((e) => [e, { lidos: 0, importados: 0, ja_existentes: 0, invalidos: 0 }])) as Record<EntityName, EntityReport>,
    erros: [],
    avisos: []
  };
  const bad = (entidade: EntityName, id: string | undefined, mensagem: string) => {
    report.resumo[entidade].invalidos++;
    report.erros.push({ entidade, id, mensagem });
  };
  const warn = (entidade: EntityName, id: string | undefined, mensagem: string) => report.avisos.push({ entidade, id, mensagem });

  const file = L.legacyFile.parse(raw);

  /** Valida lista; devolve registros válidos. */
  function validate<T extends z.ZodType>(entity: EntityName, list: unknown[], schema: T): z.infer<T>[] {
    const out: z.infer<T>[] = [];
    report.resumo[entity].lidos += list.length;
    for (const rec of list) {
      const r = schema.safeParse(rec);
      if (r.success) out.push(r.data);
      else bad(entity, (rec as { id?: string })?.id, r.error.issues.map((i) => `${i.path.join('.') || '_'}: ${i.message}`).join('; '));
    }
    return out;
  }

  /** Executa gravação idempotente: condição de falha = registro já existe. */
  async function write(entity: EntityName, id: string, fn: () => Promise<unknown>): Promise<'ok' | 'exists' | 'error'> {
    if (dry) {
      report.resumo[entity].importados++;
      return 'ok';
    }
    try {
      await fn();
      report.resumo[entity].importados++;
      return 'ok';
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (isConditionFailure(err) || status === 409) {
        report.resumo[entity].ja_existentes++;
        return 'exists';
      }
      bad(entity, id, `Falha ao gravar: ${(err as Error).message}`);
      return 'error';
    }
  }

  const companies = validate('companies', file.companies, L.legacyCompany);
  const users = validate('users', file.users, L.legacyUser);
  const customers = validate('customers', file.customers, L.legacyCustomer);
  const materials = validate('materials', file.materials, L.legacyMaterial);
  const finishes = validate('finishes', file.finishes, L.legacyPriced);
  const services = validate('services', file.services, L.legacyPriced);
  const settings = validate('settings', file.settings, L.legacySettings);
  const quotes = validate('quotes', file.quotes, L.legacyQuote);
  const topPayments = validate('payments', file.payments, L.legacyPayment);
  const topInstallations = validate('installations', file.installations, L.legacyInstallation);
  const audits = validate('audit_logs', file.audit_logs, L.legacyAudit);

  const companyIds = new Set(companies.map((c) => c.id));
  const customerById = new Map(customers.map((c) => [c.id, c]));
  const materialIds = new Set(materials.map((m) => m.id));

  // --------------------------------------------------------------- empresas
  for (const c of companies) {
    await write('companies', c.id, () => CompaniesRepositoryPutNew(c as unknown as Company));
  }

  // --------------------------------------------------------------- usuários
  for (const u of users) {
    if (!companyIds.has(u.company_id)) { bad('users', u.id, `Empresa ${u.company_id} inexistente.`); continue; }
    const mustChange = u.password_hash ? await bcrypt.compare('admin123', u.password_hash) : true;
    if (mustChange) warn('users', u.id, 'Senha padrão de demonstração detectada: troca obrigatória no primeiro acesso.');
    await write('users', u.id, () =>
      UsersRepository.create(
        u.company_id,
        { name: u.name, email: u.email, role: u.role, active: u.active, password_hash: u.password_hash, must_change_password: mustChange } as Omit<User, 'id' | 'company_id' | 'created_at' | 'updated_at'>,
        u.id,
        u.created_at
      )
    );
  }

  // --------------------------------------------------------------- catálogos e clientes
  const strip = <T extends Record<string, unknown>>(r: T) => {
    const { id, company_id, created_at, updated_at, ...rest } = r;
    return rest;
  };
  for (const c of customers) {
    if (!companyIds.has(c.company_id)) { bad('customers', c.id, `Empresa ${c.company_id} inexistente.`); continue; }
    await write('customers', c.id, () => CustomersRepository.create(c.company_id, strip(c) as never, { id: c.id, createdAt: c.created_at, updatedAt: c.updated_at }));
  }
  for (const m of materials) {
    if (!companyIds.has(m.company_id)) { bad('materials', m.id, `Empresa ${m.company_id} inexistente.`); continue; }
    await write('materials', m.id, () => MaterialsRepository.create(m.company_id, strip(m) as never, { id: m.id, createdAt: m.created_at, updatedAt: m.updated_at }));
  }
  for (const f of finishes) {
    if (!companyIds.has(f.company_id)) { bad('finishes', f.id, `Empresa ${f.company_id} inexistente.`); continue; }
    await write('finishes', f.id, () => FinishesRepository.create(f.company_id, strip(f) as never, { id: f.id, createdAt: f.created_at, updatedAt: f.updated_at }));
  }
  for (const s of services) {
    if (!companyIds.has(s.company_id)) { bad('services', s.id, `Empresa ${s.company_id} inexistente.`); continue; }
    await write('services', s.id, () => ServicesRepository.create(s.company_id, strip(s) as never, { id: s.id, createdAt: s.created_at, updatedAt: s.updated_at }));
  }
  for (const s of settings) {
    if (!companyIds.has(s.company_id)) { bad('settings', s.id, `Empresa ${s.company_id} inexistente.`); continue; }
    await write('settings', s.id, async () => {
      if (await SettingsRepository.get(s.company_id)) throw Object.assign(new Error('exists'), { status: 409 });
      await SettingsRepository.put(s as unknown as CompanySettings);
    });
  }

  // --------------------------------------------------------------- orçamentos (+ pagamentos, instalações, histórico)
  const paymentsByQuote = new Map<string, z.infer<typeof L.legacyPayment>[]>();
  for (const p of topPayments) (paymentsByQuote.get(p.quote_id) ?? paymentsByQuote.set(p.quote_id, []).get(p.quote_id)!).push(p);
  const instByQuote = new Map<string, z.infer<typeof L.legacyInstallation>[]>();
  for (const i of topInstallations) (instByQuote.get(i.quote_id) ?? instByQuote.set(i.quote_id, []).get(i.quote_id)!).push(i);
  const quoteIds = new Set(quotes.map((q) => q.id));

  for (const p of topPayments) if (!quoteIds.has(p.quote_id)) bad('payments', p.id, `Orçamento ${p.quote_id} inexistente.`);
  for (const i of topInstallations) if (!quoteIds.has(i.quote_id)) bad('installations', i.id, `Orçamento ${i.quote_id} inexistente.`);
  const maxSeq = new Map<string, number>();

  for (const q of quotes) {
    const customer = customerById.get(q.customer_id);
    if (!companyIds.has(q.company_id)) { bad('quotes', q.id, `Empresa ${q.company_id} inexistente.`); continue; }
    if (!customer) { bad('quotes', q.id, `Cliente ${q.customer_id} inexistente.`); continue; }
    const missing = q.items.filter((it) => !materialIds.has(it.material_id));
    if (missing.length) warn('quotes', q.id, `Itens com material fora do catálogo: ${missing.map((m) => m.material_id).join(', ')} (mantidos pelo nome gravado).`);

    // pagamentos: lista de topo é a fonte; se não houver, usa os embutidos no orçamento
    const embedded = ((q as { payments?: unknown[] }).payments || []) as unknown[];
    let payments = paymentsByQuote.get(q.id) ?? [];
    if (payments.length === 0 && embedded.length) {
      const parsed = validate('payments', embedded, L.legacyPayment.extend({ quote_id: z.string().optional() }));
      payments = parsed.map((p) => ({ ...p, quote_id: q.id })) as typeof payments;
    }
    const sumPay = payments.reduce((a, p) => a + Math.round(p.amount * 100), 0);
    if (payments.length && Math.abs(sumPay - Math.round(q.final_total * 100)) > 1) warn('quotes', q.id, `Soma das parcelas (${(sumPay / 100).toFixed(2)}) difere do total (${q.final_total.toFixed(2)}).`);

    let installations = instByQuote.get(q.id) ?? [];
    const embeddedInst = (q as { installation?: unknown }).installation;
    if (installations.length === 0 && embeddedInst) {
      const r = L.legacyInstallation.safeParse(embeddedInst);
      if (r.success) installations = [r.data];
    }

    // confere o motor de cálculo contra os valores históricos (apenas aviso; dados originais são preservados)
    try {
      const recalculated = calculateFullQuote({
        items: q.items.map((it) => ({ ...(it as object), material_price_per_m2: Number((it as any).material_price_per_m2 || 0) })) as never,
        pricing_method: (q as any).pricing_method || 'MARGIN',
        profit_margin: Number((q as any).profit_margin ?? 35),
        markup_factor: Number((q as any).markup_factor ?? 1.5),
        freight_mode: (q as any).freight_mode || 'FIXO',
        freight_cost: Number((q as any).freight_cost || 0),
        freight_distribution: (q as any).freight_distribution || 'GLOBAL'
      });
      if (Math.abs(recalculated.final_total - q.final_total) > 0.5) {
        warn('quotes', q.id, `Total histórico R$ ${q.final_total.toFixed(2)} difere do recálculo atual R$ ${recalculated.final_total.toFixed(2)} (valor histórico preservado).`);
      }
    } catch { /* ignora */ }

    const qAny = q as Record<string, any>;
    const items = q.items.map((it) => ({ ...(it as object), quote_id: q.id })) as unknown as QuoteItem[];
    const core: QuoteCore = {
      ...(strip({ ...qAny, items: undefined, payments: undefined, installation: undefined, customer: undefined }) as object),
      id: q.id,
      company_id: q.company_id,
      customer_id: q.customer_id,
      customer: customer as unknown as Customer,
      items,
      version: 1,
      created_at: q.created_at,
      updated_at: q.updated_at
    } as unknown as QuoteCore;

    const ops: TxOp[] = [QuotesRepository.putMetaOp(core)];
    for (const p of payments) {
      ops.push(PaymentsRepository.putOp(q.company_id, {
        ...(p as unknown as QuotePayment), company_id: q.company_id, quote_id: q.id, quote_number: q.quote_number, customer_name: customer.name,
        percentage: Number((p as any).percentage || 0), paid_date: (p as any).paid_date ?? null
      }));
    }
    for (const i of installations) {
      ops.push(InstallationsRepository.putOp(q.company_id, { ...(i as unknown as Installation), company_id: q.company_id, quote_id: q.id, quote_number: q.quote_number, customer_name: customer.name }));
    }
    ops.push(QuotesRepository.historyOp(q.company_id, { quote_id: q.id, action: 'MIGRACAO', summary: 'Importado do banco JSON legado', new_data: { status: q.status, final_total: q.final_total } }));

    // Transação "tudo ou nada" por orçamento; já existente → condição falha → conta como já existente.
    const outcome = await write('quotes', q.id, () => transactWrite(ops));
    if (outcome === 'ok') {
      report.resumo.payments.importados += payments.length;
      report.resumo.installations.importados += installations.length;
    } else if (outcome === 'exists') {
      report.resumo.payments.ja_existentes += payments.length;
      report.resumo.installations.ja_existentes += installations.length;
    }
    // pagamentos/instalações embutidos (fora da lista de topo) também contam como lidos
    report.resumo.payments.lidos += Math.max(0, payments.length - (paymentsByQuote.get(q.id)?.length ?? 0));
    report.resumo.installations.lidos += Math.max(0, installations.length - (instByQuote.get(q.id)?.length ?? 0));

    const m = /^ORC-(\d{4})-(\d+)$/.exec(q.quote_number);
    if (m) {
      const key = `${q.company_id}|${m[1]}`;
      maxSeq.set(key, Math.max(maxSeq.get(key) ?? 0, Number(m[2])));
    } else warn('quotes', q.id, `Número de orçamento fora do padrão ORC-AAAA-NNN: ${q.quote_number}`);
  }

  // contadores de numeração: nunca regride, apenas garante que novos números não colidam
  if (!dry) {
    for (const [key, max] of maxSeq) {
      const [co, year] = key.split('|');
      await QuotesRepository.ensureCounterAtLeast(co, Number(year), max);
    }
  }

  // --------------------------------------------------------------- auditoria
  for (const a of audits) {
    if (!companyIds.has(a.company_id)) { bad('audit_logs', a.id, `Empresa ${a.company_id} inexistente.`); continue; }
    await write('audit_logs', a.id, () =>
      putItem({ PK: auditPK(a.company_id, a.created_at.slice(0, 7)), SK: `${a.created_at}#${a.id}`, _type: 'AUDIT', ...a }, { ifNotExists: true })
    );
  }

  report.concluido_em = new Date().toISOString();
  return report;
}

async function CompaniesRepositoryPutNew(c: Company) {
  if (await CompaniesRepository.get(c.id)) throw Object.assign(new Error('exists'), { status: 409 });
  await CompaniesRepository.put(c);
}

// ------------------------------------------------------------------ CLI
function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function printReport(r: MigrationReport) {
  console.log(`\nMigração (${r.modo}) – origem: ${r.origem}`);
  console.table(Object.fromEntries(Object.entries(r.resumo).map(([k, v]) => [k, v])));
  if (r.avisos.length) {
    console.log(`\nAvisos (${r.avisos.length}):`);
    r.avisos.forEach((a) => console.log(`  • [${a.entidade}] ${a.id ?? ''} ${a.mensagem}`));
  }
  if (r.erros.length) {
    console.log(`\nErros (${r.erros.length}):`);
    r.erros.forEach((e) => console.log(`  ✖ [${e.entidade}] ${e.id ?? ''} ${e.mensagem}`));
  }
}

async function main() {
  const file = argValue('--file') || 'data/marmoraria_db.json';
  const dry = process.argv.includes('--dry-run');
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const report = await migrateJson(raw, { dryRun: dry, origin: file });
  const out = argValue('--report') || `migration-report-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  writeFileSync(out, JSON.stringify(report, null, 2));
  printReport(report);
  console.log(`\nRelatório salvo em ${out}`);
  if (report.erros.length) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error('Falha na migração:', e);
    process.exit(1);
  });
}

export type { Material, Finish, ServiceItem };
