import { Response } from 'express';
import { 
  QuotesRepository, 
  CustomersRepository, 
  MaterialsRepository, 
  CompaniesRepository, 
  AuditLogsRepository, 
  SettingsRepository 
} from '../database/db.js';
import { calculateFullQuote } from '../services/quoteCalculator.js';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { QuoteStatus, QuoteItem, QuotePayment } from '../types/index.js';

export function calculatePreview(req: AuthenticatedRequest, res: Response): void {
  try {
    const result = calculateFullQuote(req.body);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
}

export function listQuotes(req: AuthenticatedRequest, res: Response): void {
  try {
    const { 
      query, 
      customer_id, 
      status, 
      startDate, 
      endDate, 
      minValue, 
      maxValue 
    } = req.query;

    const quotes = QuotesRepository.findAll({
      query: query as string,
      customer_id: customer_id as string,
      status: status as QuoteStatus,
      startDate: startDate as string,
      endDate: endDate as string,
      minValue: minValue ? Number(minValue) : undefined,
      maxValue: maxValue ? Number(maxValue) : undefined
    });

    res.json(quotes);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function getQuoteById(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const quote = QuotesRepository.findById(id);
    if (!quote) {
      res.status(404).json({ error: 'Orçamento não encontrado' });
      return;
    }
    const company = CompaniesRepository.get(quote.company_id);
    res.json({ ...quote, company });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function createQuote(req: AuthenticatedRequest, res: Response): void {
  try {
    const {
      customer_id,
      issue_date,
      expiration_date,
      delivery_deadline,
      payment_terms,
      pricing_method = 'MARGIN',
      profit_margin = 35,
      markup_factor = 1.5,
      freight_mode = 'FIXO',
      freight_cost = 0,
      freight_distance_km = 0,
      freight_rate_per_km = 0,
      freight_distribution = 'GLOBAL',
      items = [],
      installation_included = false,
      installation_details,
      payments = [],
      notes
    } = req.body;

    // Strict Validations
    if (!customer_id) {
      res.status(400).json({ error: 'Cliente é obrigatório para gerar o orçamento.' });
      return;
    }

    const customer = CustomersRepository.findById(customer_id);
    if (!customer) {
      res.status(400).json({ error: 'Cliente selecionado não foi encontrado.' });
      return;
    }

    if (!items || items.length === 0) {
      res.status(400).json({ error: 'O orçamento deve conter ao menos 1 peça.' });
      return;
    }

    // Validate and enrich items with current material prices
    for (const item of items) {
      if (!item.material_id) {
        res.status(400).json({ error: `Material é obrigatório para a peça: ${item.description || 'Sem descrição'}` });
        return;
      }
      if (Number(item.quantity) <= 0) {
        res.status(400).json({ error: 'A quantidade de cada peça deve ser maior que zero.' });
        return;
      }
      if (Number(item.length_cm) <= 0 || Number(item.width_cm) <= 0) {
        res.status(400).json({ error: 'Comprimento e largura em centímetros devem ser maiores que zero.' });
        return;
      }

      const mat = MaterialsRepository.findById(item.material_id);
      if (mat) {
        item.material_name = mat.name;
        if (!item.material_price_per_m2 || item.material_price_per_m2 <= 0) {
          item.material_price_per_m2 = mat.price_per_m2;
        }
      }
    }

    if (pricing_method === 'MARGIN' && (profit_margin < 0 || profit_margin >= 100)) {
      res.status(400).json({ error: 'A margem de lucro deve estar entre 0% e 99.99%.' });
      return;
    }

    if (pricing_method === 'MARKUP' && markup_factor <= 0) {
      res.status(400).json({ error: 'O markup deve ser maior que zero.' });
      return;
    }

    // Recalculate accurately on the backend
    const calculated = calculateFullQuote({
      items,
      pricing_method,
      profit_margin: Number(profit_margin),
      markup_factor: Number(markup_factor),
      freight_mode,
      freight_cost: Number(freight_cost),
      freight_distance_km: Number(freight_distance_km),
      freight_rate_per_km: Number(freight_rate_per_km),
      freight_distribution
    });

    const quoteNumber = QuotesRepository.getNextQuoteNumber();
    const today = new Date().toISOString().split('T')[0];
    const defaultExp = new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0];

    // Process payments schedule
    let finalPayments: QuotePayment[] = [];
    if (payments && payments.length > 0) {
      finalPayments = payments.map((p: any) => ({
        id: `pay-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
        quote_id: '',
        description: p.description || 'Parcela',
        percentage: Number(p.percentage) || 0,
        amount: Number(p.amount) || Math.round((calculated.final_total * (Number(p.percentage) / 100)) * 100) / 100,
        due_date: p.due_date || today,
        status: p.status || 'PENDENTE'
      }));
    } else {
      // Default 50% signal / 50% delivery
      const half = Math.round((calculated.final_total / 2) * 100) / 100;
      finalPayments = [
        {
          id: `pay-${Date.now().toString(36)}-1`,
          quote_id: '',
          description: 'Sinal (50%)',
          percentage: 50,
          amount: half,
          due_date: today,
          status: 'PENDENTE'
        },
        {
          id: `pay-${Date.now().toString(36)}-2`,
          quote_id: '',
          description: 'Saldo na Entrega (50%)',
          percentage: 50,
          amount: Math.round((calculated.final_total - half) * 100) / 100,
          due_date: new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
          status: 'PENDENTE'
        }
      ];
    }

    const newQuote = QuotesRepository.create({
      company_id: req.user?.company_id || 'comp-001',
      customer_id,
      customer,
      quote_number: quoteNumber,
      status: 'RASCUNHO',
      issue_date: issue_date || today,
      expiration_date: expiration_date || defaultExp,
      delivery_deadline: delivery_deadline || 'Até 10 dias úteis',
      payment_terms: payment_terms || 'Sinal de 50% e restante na entrega',
      pricing_method,
      profit_margin: Number(profit_margin),
      markup_factor: Number(markup_factor),
      subtotal: calculated.final_total,
      material_cost: calculated.material_cost,
      finishing_cost: calculated.finishing_cost,
      service_cost: calculated.service_cost,
      labor_cost: calculated.labor_cost,
      freight_mode,
      freight_cost: calculated.freight_cost,
      freight_distance_km: Number(freight_distance_km),
      freight_rate_per_km: Number(freight_rate_per_km),
      freight_distribution,
      other_cost: calculated.other_cost,
      total_cost: calculated.total_cost,
      profit_amount: calculated.profit_amount,
      final_total: calculated.final_total,
      installation_included: Boolean(installation_included),
      notes: notes || '',
      created_by: req.user?.id || 'usr-admin-01',
      created_by_name: req.user?.name || 'Administrador',
      items: calculated.items.map((it: any) => ({
        ...it,
        id: `qi-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
        quote_id: ''
      })),
      payments: finalPayments,
      installation: installation_included ? {
        id: `inst-${Date.now().toString(36)}`,
        quote_id: '',
        quote_number: quoteNumber,
        customer_name: customer.name,
        scheduled_date: installation_details?.scheduled_date || new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
        scheduled_time: installation_details?.scheduled_time || '09:00',
        address: installation_details?.address || `${customer.address || ''}, ${customer.number || ''} - ${customer.city || ''}/${customer.state || ''}`,
        responsible_team: installation_details?.responsible_team || 'Equipe Padrão',
        status: 'AGENDADA',
        notes: installation_details?.notes || '',
        created_at: new Date().toISOString()
      } : null
    });

    // Fix quote_id in items
    newQuote.items.forEach(i => i.quote_id = newQuote.id);
    newQuote.payments.forEach(p => p.quote_id = newQuote.id);
    if (newQuote.installation) {
      newQuote.installation.quote_id = newQuote.id;
    }

    AuditLogsRepository.log({
      company_id: newQuote.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'CRIACAO_ORCAMENTO',
      entity: 'quotes',
      entity_id: newQuote.id,
      new_data: { quote_number: newQuote.quote_number, final_total: newQuote.final_total }
    });

    res.status(201).json(newQuote);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function updateQuote(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const existing = QuotesRepository.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'Orçamento não encontrado' });
      return;
    }

    const {
      customer_id,
      issue_date,
      expiration_date,
      delivery_deadline,
      payment_terms,
      pricing_method = existing.pricing_method,
      profit_margin = existing.profit_margin,
      markup_factor = existing.markup_factor,
      freight_mode = existing.freight_mode,
      freight_cost = existing.freight_cost,
      freight_distance_km = existing.freight_distance_km,
      freight_rate_per_km = existing.freight_rate_per_km,
      freight_distribution = existing.freight_distribution,
      items = existing.items,
      installation_included,
      notes,
      payments
    } = req.body;

    const customer = customer_id ? CustomersRepository.findById(customer_id) : existing.customer;

    // Recalculate full quote values
    const calculated = calculateFullQuote({
      items,
      pricing_method,
      profit_margin: Number(profit_margin),
      markup_factor: Number(markup_factor),
      freight_mode,
      freight_cost: Number(freight_cost),
      freight_distance_km: Number(freight_distance_km),
      freight_rate_per_km: Number(freight_rate_per_km),
      freight_distribution
    });

    const updated = QuotesRepository.update(id, {
      customer_id: customer_id || existing.customer_id,
      customer: customer || existing.customer,
      issue_date: issue_date || existing.issue_date,
      expiration_date: expiration_date || existing.expiration_date,
      delivery_deadline: delivery_deadline !== undefined ? delivery_deadline : existing.delivery_deadline,
      payment_terms: payment_terms !== undefined ? payment_terms : existing.payment_terms,
      pricing_method,
      profit_margin: Number(profit_margin),
      markup_factor: Number(markup_factor),
      subtotal: calculated.final_total,
      material_cost: calculated.material_cost,
      finishing_cost: calculated.finishing_cost,
      service_cost: calculated.service_cost,
      labor_cost: calculated.labor_cost,
      freight_mode,
      freight_cost: calculated.freight_cost,
      freight_distance_km: Number(freight_distance_km),
      freight_rate_per_km: Number(freight_rate_per_km),
      freight_distribution,
      other_cost: calculated.other_cost,
      total_cost: calculated.total_cost,
      profit_amount: calculated.profit_amount,
      final_total: calculated.final_total,
      installation_included: installation_included !== undefined ? Boolean(installation_included) : existing.installation_included,
      notes: notes !== undefined ? notes : existing.notes,
      items: calculated.items.map((it: any) => ({
        ...it,
        id: it.id || `qi-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
        quote_id: id
      })),
      payments: payments || existing.payments
    });

    AuditLogsRepository.log({
      company_id: updated.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'EDICAO_ORCAMENTO',
      entity: 'quotes',
      entity_id: updated.id,
      old_data: { final_total: existing.final_total, status: existing.status },
      new_data: { final_total: updated.final_total, status: updated.status }
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function duplicateQuote(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const duplicated = QuotesRepository.duplicate(
      id, 
      req.user?.id || 'usr-admin-01', 
      req.user?.name || 'Administrador'
    );

    AuditLogsRepository.log({
      company_id: duplicated.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'DUPLICACAO_ORCAMENTO',
      entity: 'quotes',
      entity_id: duplicated.id,
      new_data: { new_quote_number: duplicated.quote_number, original_id: id }
    });

    res.status(201).json(duplicated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function updateQuoteStatus(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses: QuoteStatus[] = [
      'RASCUNHO', 'ENVIADO', 'EM_ANALISE', 'APROVADO', 
      'RECUSADO', 'EXPIRADO', 'CANCELADO', 'CONCLUIDO'
    ];

    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Status informado é inválido.' });
      return;
    }

    const existing = QuotesRepository.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'Orçamento não encontrado' });
      return;
    }

    const oldStatus = existing.status;
    const updated = QuotesRepository.updateStatus(id, status);

    AuditLogsRepository.log({
      company_id: updated.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'STATUS_ALTERADO',
      entity: 'quotes',
      entity_id: updated.id,
      old_data: { status: oldStatus },
      new_data: { status }
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function deleteQuote(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const existing = QuotesRepository.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'Orçamento não encontrado' });
      return;
    }

    QuotesRepository.delete(id);

    AuditLogsRepository.log({
      company_id: existing.company_id,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'EXCLUSAO_ORCAMENTO',
      entity: 'quotes',
      entity_id: id,
      old_data: { quote_number: existing.quote_number, customer: existing.customer?.name }
    });

    res.json({ message: 'Orçamento excluído com sucesso.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}
