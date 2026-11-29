import { Response } from 'express';
import { 
  InstallationsRepository, 
  SettingsRepository, 
  CompaniesRepository, 
  AuditLogsRepository 
} from '../database/db.js';
import { AuthenticatedRequest } from '../middlewares/auth.js';

// ==========================================
// INSTALAÇÕES
// ==========================================
export function listInstallations(req: AuthenticatedRequest, res: Response): void {
  try {
    const status = req.query.status as any;
    const installations = InstallationsRepository.findAll(status);
    res.json(installations);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function createInstallation(req: AuthenticatedRequest, res: Response): void {
  try {
    const { quote_id, quote_number, customer_name, scheduled_date, scheduled_time, address, responsible_team, notes, status } = req.body;
    if (!quote_id || !scheduled_date) {
      res.status(400).json({ error: 'Orçamento e data de agendamento são obrigatórios.' });
      return;
    }

    const installation = InstallationsRepository.create({
      quote_id,
      quote_number: quote_number || 'ORC',
      customer_name: customer_name || 'Cliente',
      scheduled_date,
      scheduled_time: scheduled_time || '09:00',
      address: address || '',
      responsible_team: responsible_team || 'Equipe de Montagem',
      status: status || 'AGENDADA',
      notes: notes || ''
    });

    res.status(201).json(installation);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function updateInstallation(req: AuthenticatedRequest, res: Response): void {
  try {
    const { id } = req.params;
    const updated = InstallationsRepository.update(id, req.body);
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

// ==========================================
// CONFIGURAÇÕES E EMPRESA
// ==========================================
export function getCompanySettings(req: AuthenticatedRequest, res: Response): void {
  try {
    const companyId = req.user?.company_id || 'comp-001';
    const company = CompaniesRepository.get(companyId);
    const settings = SettingsRepository.get(companyId);
    res.json({ company, settings });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export function updateCompanySettings(req: AuthenticatedRequest, res: Response): void {
  try {
    const companyId = req.user?.company_id || 'comp-001';
    const { company, settings } = req.body;

    let updatedCompany = null;
    let updatedSettings = null;

    if (company) {
      updatedCompany = CompaniesRepository.update(companyId, company);
    }
    if (settings) {
      updatedSettings = SettingsRepository.update(companyId, settings);
    }

    AuditLogsRepository.log({
      company_id: companyId,
      user_id: req.user?.id,
      user_name: req.user?.name,
      action: 'CONFIGURACOES_ALTERADAS',
      entity: 'settings',
      entity_id: companyId,
      new_data: { company: updatedCompany, settings: updatedSettings }
    });

    res.json({
      company: updatedCompany || CompaniesRepository.get(companyId),
      settings: updatedSettings || SettingsRepository.get(companyId)
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

// ==========================================
// AUDITORIA
// ==========================================
export function listAuditLogs(req: AuthenticatedRequest, res: Response): void {
  try {
    const limit = Number(req.query.limit) || 100;
    const logs = AuditLogsRepository.findAll(limit);
    res.json(logs);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}
