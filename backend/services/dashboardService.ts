import type { AuthContext } from '../middleware/auth.js';
import { PaymentsRepository } from '../repositories/paymentsRepository.js';
import { QuotesRepository, summarize } from '../repositories/quotesRepository.js';
import { fromCents, toCents, toScaled } from './money.js';
import { todayIso } from './paymentSchedule.js';

const OPEN = ['RASCUNHO', 'ENVIADO', 'EM_ANALISE'];
const APPROVED = ['APROVADO', 'CONCLUIDO'];
const REJECTED = ['RECUSADO', 'CANCELADO'];

export const DashboardService = {
  /**
   * Indicadores calculados com os dados reais da janela de `months` meses (padrão 12).
   * Custos e lucro estimados consideram apenas orçamentos APROVADOS/CONCLUÍDOS (a versão anterior
   * somava também rascunhos e recusados, inflando o lucro).
   */
  async build(auth: AuthContext, months = 12) {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
    const startIso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-01`;

    const quotes = await QuotesRepository.listRange(auth.companyId, startIso);
    const sum = (list: { v: number }[]) => fromCents(list.reduce((a, x) => a + toCents(x.v), 0));
    const by = (statuses: string[]) => quotes.filter((q) => statuses.includes(q.status));

    const open = by(OPEN);
    const approved = by(APPROVED);
    const rejected = by(REJECTED);

    const monthly = new Map<string, { month: string; quotes: number; quoted: number; revenue: number; profit: number }>();
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthly.set(key, { month: key, quotes: 0, quoted: 0, revenue: 0, profit: 0 });
    }
    for (const q of quotes) {
      const m = monthly.get(q.issue_date.slice(0, 7));
      if (!m) continue;
      m.quotes += 1;
      m.quoted += toCents(q.final_total);
      if (APPROVED.includes(q.status)) {
        m.revenue += toCents(q.final_total);
        m.profit += toCents(q.profit_amount);
      }
    }

    const materialUsage = new Map<string, { name: string; count: number; area: number }>();
    const serviceUsage = new Map<string, { name: string; count: number }>();
    // Uso de materiais/serviços considera orçamentos aprovados (o que realmente será produzido).
    for (const q of approved) {
      for (const item of q.items || []) {
        const name = item.material_name || 'Material';
        const m = materialUsage.get(name) ?? { name, count: 0, area: 0 };
        m.count += item.quantity || 1;
        m.area += toScaled(item.total_area_m2 || 0, 4);
        materialUsage.set(name, m);
        for (const s of item.services || []) {
          const e = serviceUsage.get(s.name) ?? { name: s.name, count: 0 };
          e.count += s.quantity || 1;
          serviceUsage.set(s.name, e);
        }
      }
    }

    const openPayments = await PaymentsRepository.listOpen(auth.companyId);
    const today = todayIso();

    return {
      window_months: months,
      cards: {
        total_quotes: quotes.length,
        open_quotes: open.length,
        approved_quotes: approved.length,
        rejected_quotes: rejected.length,
        total_quoted_value: sum(quotes.map((q) => ({ v: q.final_total }))),
        open_value: sum(open.map((q) => ({ v: q.final_total }))),
        approved_value: sum(approved.map((q) => ({ v: q.final_total }))),
        total_cost: sum(approved.map((q) => ({ v: q.total_cost }))),
        estimated_profit: sum(approved.map((q) => ({ v: q.profit_amount }))),
        receivable_total: sum(openPayments.map((p) => ({ v: p.amount }))),
        receivable_overdue: sum(openPayments.filter((p) => p.due_date < today).map((p) => ({ v: p.amount })))
      },
      charts: {
        monthly: [...monthly.values()].map((m) => ({ month: m.month, quotes: m.quotes, quoted: fromCents(m.quoted), revenue: fromCents(m.revenue), profit: fromCents(m.profit) })),
        top_materials: [...materialUsage.values()].sort((a, b) => b.area - a.area).slice(0, 5).map((m) => ({ ...m, area: m.area / 10000 })),
        top_services: [...serviceUsage.values()].sort((a, b) => b.count - a.count).slice(0, 5)
      },
      recent_quotes: quotes.slice(0, 8).map(summarize)
    };
  }
};
