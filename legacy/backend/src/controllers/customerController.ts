import { Response } from 'express';
import { CustomersRepository, QuotesRepository, AuditLogsRepository } from '../database/db.js';
import { AuthenticatedRequest } from '../middlewares/auth.js';

export function listCustomers(req: AuthenticatedRequest, res: Response): void {
  try {
    const { query, city, active } = req.query;
    const activeFilter = active !== undefined ? active === 'true' : undefined;
    const customers = CustomersRepository.findAll({
      query: query as string,
      city: city as string,
      active: activeFilter
    });
    res.json(customers);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function getCustomerById(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const customer = CustomersRepository.findById(id);
    if (!customer) {
      res.status(404).json({ error: 'Cliente não encontrado' });
      return;
    }

    // Get quotes history for this customer
    const quotes = QuotesRepository.findAll({ customer_id: id });
    const totalQuoted = quotes.reduce((acc, q) => acc + q.final_total, 0);
    const approvedQuotes = quotes.filter(q => q.status === 'APROVADO' || q.status === 'CONCLUIDO');
    const totalApproved = approvedQuotes.reduce((acc, q) => acc + q.final_total, 0);

    res.json({
      ...customer,
      quotes,
      stats: {
        total_quotes_count: quotes.length,
        approved_quotes_count: approvedQuotes.length,
        total_quoted: Math.round(totalQuoted * 100) / 100,
        total_approved: Math.round(totalApproved * 100) / 100
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function createCustomer(req: AuthenticatedRequest, res: Response): void {
  try {
    const { name, phone, email, document, address, number, complement, neighborhood, city, state, zip_code, notes } = req.body;
    if (!name || name.trim() === '') {
      res.status(400).json({ error: 'Nome do cliente é obrigatório.' });
      return;
    }

    const customer = CustomersRepository.create({
      company_id: req.user?.company_id || 'comp-001',
      name: name.trim(),
      phone: phone || '',
      email: email || '',
      document: document || '',
      address: address || '',
      number: number || '',
      complement: complement || '',
      neighborhood: neighborhood || '',
      city: city || '',
      state: state || '',
      zip_code: zip_code || '',
      notes: notes || '',
      active: true
    });

    AuditLogsRepository.log({
      company_id: customer.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'CRIACAO',
      entity: 'customers',
      entity_id: customer.id,
      new_data: customer
    });

    res.status(201).json(customer);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function updateCustomer(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const old = CustomersRepository.findById(id);
    if (!old) {
      res.status(404).json({ error: 'Cliente não encontrado' });
      return;
    }

    const updated = CustomersRepository.update(id, req.body);

    AuditLogsRepository.log({
      company_id: updated.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'EDICAO',
      entity: 'customers',
      entity_id: updated.id,
      old_data: old,
      new_data: updated
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function deleteCustomer(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const old = CustomersRepository.findById(id);
    if (!old) {
      res.status(404).json({ error: 'Cliente não encontrado' });
      return;
    }

    // Check if customer has quotes
    const quotes = QuotesRepository.findAll({ customer_id: id });
    if (quotes.length > 0) {
      // Soft deactivate instead to protect quotes integrity
      const deactivated = CustomersRepository.update(id, { active: false });
      AuditLogsRepository.log({
        company_id: deactivated.company_id,
        user_id: req.user?.id,
        user_name: req.user?.name,
        action: 'DESATIVACAO',
        entity: 'customers',
        entity_id: deactivated.id,
        old_data: old,
        new_data: deactivated
      });
      res.json({ message: 'Cliente desativado com sucesso (possui histórico de orçamentos vinculados).' });
      return;
    }

    CustomersRepository.delete(id);
    AuditLogsRepository.log({
      company_id: old.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'EXCLUSAO',
      entity: 'customers',
      entity_id: id,
      old_data: old
    });

    res.json({ message: 'Cliente excluído com sucesso.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}
