import type { AuthContext } from '../middleware/auth.js';
import { PaymentsRepository } from '../repositories/paymentsRepository.js';
import { QuotesRepository } from '../repositories/quotesRepository.js';
import { brDate, toCsv } from './csv.js';
import { todayIso } from './paymentSchedule.js';
import type { PaymentStatus, QuoteStatus } from '../types/index.js';

const MAX_ROWS = 5000;

export const ExportService = {
  async quotes(auth: AuthContext, f: { status?: QuoteStatus; startDate?: string; endDate?: string }) {
    const rows: (string | number)[][] = [];
    let cursor: string | null | undefined;
    do {
      const page = await QuotesRepository.list(auth.companyId, { ...f, limit: 200, cursor });
      for (const q of page.items) {
        rows.push([q.quote_number, q.customer?.name ?? '', brDate(q.issue_date), brDate(q.expiration_date), q.status, q.final_total, q.total_cost, q.profit_amount, q.items_count ?? '']);
      }
      cursor = page.next_cursor;
    } while (cursor && rows.length < MAX_ROWS);
    return toCsv(['Número', 'Cliente', 'Emissão', 'Validade', 'Status', 'Total (R$)', 'Custo (R$)', 'Lucro (R$)', 'Peças'], rows);
  },

  async payments(auth: AuthContext, f: { status?: PaymentStatus; from?: string; to?: string }) {
    const today = todayIso();
    const rows: (string | number)[][] = [];
    let cursor: string | null | undefined;
    do {
      const page = await PaymentsRepository.list(auth.companyId, { ...f, status: f.status === 'ATRASADO' ? undefined : f.status, limit: 200, cursor });
      for (const p of page.items) {
        const overdue = (p.status === 'PENDENTE' || p.status === 'PARCIAL') && p.due_date < today;
        if (f.status === 'ATRASADO' && !overdue) continue;
        rows.push([p.quote_number ?? '', p.customer_name ?? '', p.description, brDate(p.due_date), brDate(p.paid_date), p.amount, overdue ? 'ATRASADO' : p.status]);
      }
      cursor = page.next_cursor;
    } while (cursor && rows.length < MAX_ROWS);
    return toCsv(['Orçamento', 'Cliente', 'Parcela', 'Vencimento', 'Pago em', 'Valor (R$)', 'Situação'], rows);
  }
};
