import type { Company, CompanySettings } from '../types/index.js';
import { companyPK, SK, stripInternal } from '../database/keys.js';
import { getItem, newId, nowIso, putItem } from '../database/ops.js';
import { notFound } from '../core/errors.js';

export const CompaniesRepository = {
  async get(companyId: string): Promise<Company | undefined> {
    const item = await getItem({ PK: companyPK(companyId), SK: SK.profile });
    return item ? (stripInternal(item) as unknown as Company) : undefined;
  },

  async put(company: Company): Promise<Company> {
    await putItem({ PK: companyPK(company.id), SK: SK.profile, _type: 'COMPANY', ...company });
    return company;
  },

  async update(companyId: string, patch: Partial<Company>): Promise<Company> {
    const existing = await this.get(companyId);
    if (!existing) throw notFound('Empresa não encontrada.');
    const merged: Company = { ...existing, ...patch, id: existing.id, updated_at: nowIso() };
    await putItem({ PK: companyPK(companyId), SK: SK.profile, _type: 'COMPANY', ...merged }, { condition: 'attribute_exists(PK)' });
    return merged;
  }
};

export const SettingsRepository = {
  async get(companyId: string): Promise<CompanySettings | undefined> {
    const item = await getItem({ PK: companyPK(companyId), SK: SK.settings });
    return item ? (stripInternal(item) as unknown as CompanySettings) : undefined;
  },

  async put(settings: CompanySettings): Promise<CompanySettings> {
    await putItem({ PK: companyPK(settings.company_id), SK: SK.settings, _type: 'SETTINGS', ...settings });
    return settings;
  },

  async update(companyId: string, patch: Partial<CompanySettings>): Promise<CompanySettings> {
    const existing = await this.get(companyId);
    const now = nowIso();
    const merged: CompanySettings = existing
      ? { ...existing, ...patch, id: existing.id, company_id: companyId, updated_at: now }
      : ({ id: newId('sett'), company_id: companyId, created_at: now, ...patch, updated_at: now } as CompanySettings);
    await putItem({ PK: companyPK(companyId), SK: SK.settings, _type: 'SETTINGS', ...merged });
    return merged;
  }
};
