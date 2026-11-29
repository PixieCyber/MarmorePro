import { Response } from 'express';
import { PaymentsRepository, QuotesRepository, AuditLogsRepository } from '../database/db.js';
import { AuthenticatedRequest } from '../middlewares/auth.js';

export function getFinanceOverview(req: AuthenticatedRequest, res: Response): void {
  try {
    const payments = PaymentsRepository.findAll();
    const quotes = QuotesRepository.findAll();

    const quoteMap = new Map(quotes.map(q => [q.id, q]));

    // Enrich payments with quote number and customer name
    const enrichedPayments = payments.map(p => {
      const q = quoteMap.get(p.quote_id);
      return {
        ...p,
        quote_number: q?.quote_number || 'N/A',
        customer_name: q?.customer?.name || 'Cliente Geral'
      };
    });

    const totalReceived = enrichedPayments
      .filter(p => p.status === 'PAGO')
      .reduce((acc, p) => acc + p.amount, 0);

    const totalPending = enrichedPayments
      .filter(p => p.status === 'PENDENTE' || p.status === 'PARCIAL')
      .reduce((acc, p) => acc + p.amount, 0);

    const todayStr = new Date().toISOString().split('T')[0];
    const totalOverdue = enrichedPayments
      .filter(p => p.status === 'PENDENTE' && p.due_date < todayStr)
      .reduce((acc, p) => acc + p.amount, 0);

    res.json({
      summary: {
        total_received: Math.round(totalReceived * 100) / 100,
        total_pending: Math.round(totalPending * 100) / 100,
        total_overdue: Math.round(totalOverdue * 100) / 100
      },
      payments: enrichedPayments.sort((a, b) => a.due_date.localeCompare(b.due_date))
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function updatePaymentStatus(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const { status, paid_date } = req.body;
    
    if (!['PENDENTE', 'PARCIAL', 'PAGO', 'ATRASADO'].includes(status)) {
      res.status(400).json({ error: 'Status de pagamento inválido.' });
      return;
    }

    const updated = PaymentsRepository.updateStatus(id, status, paid_date);

    AuditLogsRepository.log({
      company_id: req.user?.company_id || 'comp-001',
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'STATUS_PAGAMENTO',
      entity: 'payments',
      entity_id: id,
      new_data: { status, paid_date }
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}
