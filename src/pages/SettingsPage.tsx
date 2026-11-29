import { useUi } from '../context/UiContext';
import { errorMessage } from '../utils/formatters';
import React, { useState, useEffect } from 'react';
import { Building, Percent, Save, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { logoUrl } from '../assets';

/** Reduz a imagem no navegador (máx. 400px) para caber no limite do servidor. */
async function shrinkImage(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Use uma imagem PNG, JPG ou WEBP.');
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 400 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.9, 0.75, 0.6, 0.45]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length < 240_000) return url;
  }
  throw new Error('Imagem muito grande. Escolha uma menor.');
}
import { Company, CompanySettings } from '../types';

export const SettingsPage: React.FC = () => {
  const { toast } = useUi();
  const { can, refreshCompany } = useAuth();
  const canEdit = can('settings:write');
  const [company, setCompany] = useState<Partial<Company>>({});
  const [settings, setSettings] = useState<Partial<CompanySettings>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await api.getCompanySettings();
      setCompany(res.company);
      setSettings(res.settings);
    } catch (err) {
      console.error('Erro ao carregar configurações:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.updateCompanySettings({
        company,
        settings
      });
      await refreshCompany();
      setSuccessMessage('Configurações da empresa e parâmetros de cálculo atualizados com sucesso!');
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      toast('error', `Erro ao salvar configurações: ${errorMessage(err)}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-xs text-slate-500">Carregando configurações...</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">
          Configurações da Empresa & Parâmetros de Precificação
        </h2>
        <p className="text-xs text-slate-500">
          Dados cadastrais exibidos nos orçamentos impressos e regras padrão de formação de preço
        </p>
      </div>

      {successMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <fieldset disabled={!canEdit} className="space-y-6 min-w-0">
        {/* Company Info */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Building className="w-4 h-4 text-slate-700" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Dados Cadastrais da Marmoraria
            </h3>
          </div>

          <div className="flex items-center gap-4">
            <img src={company.logo || logoUrl} alt="Logotipo atual" className="h-16 w-16 rounded-lg border border-slate-200 object-cover" />
            {canEdit && (
              <div className="space-x-2 text-xs">
                <label className="btn-secondary cursor-pointer !py-2 text-xs">
                  Trocar logotipo
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    try {
                      const res = await api.uploadLogo(await shrinkImage(f));
                      setCompany((prev) => ({ ...prev, logo: res.company.logo }));
                      await refreshCompany();
                      toast('success', 'Logotipo atualizado.');
                    } catch (err) { toast('error', errorMessage(err)); }
                  }} />
                </label>
                {company.logo && <button type="button" className="text-slate-500 underline" onClick={async () => {
                  try { await api.removeLogo(); setCompany((p) => ({ ...p, logo: '' })); await refreshCompany(); toast('success', 'Logotipo removido.'); }
                  catch (err) { toast('error', errorMessage(err)); }
                }}>Remover</button>}
                <p className="mt-1 text-[11px] text-slate-500">Aparece no menu e nos orçamentos. A troca é aplicada na hora.</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Razão Social</label>
              <input
                type="text"
                value={company.name || ''}
                onChange={(e) => setCompany(prev => ({ ...prev, name: e.target.value }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nome Fantasia (Cabeçalho)</label>
              <input
                type="text"
                value={company.trade_name || ''}
                onChange={(e) => setCompany(prev => ({ ...prev, trade_name: e.target.value }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">CNPJ</label>
              <input
                type="text"
                value={company.document || ''}
                onChange={(e) => setCompany(prev => ({ ...prev, document: e.target.value }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Inscrição Estadual</label>
              <input
                type="text"
                value={company.state_registration || ''}
                onChange={(e) => setCompany(prev => ({ ...prev, state_registration: e.target.value }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Telefone Principal</label>
              <input
                type="text"
                value={company.phone || ''}
                onChange={(e) => setCompany(prev => ({ ...prev, phone: e.target.value }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">E-mail Comercial</label>
              <input
                type="email"
                value={company.email || ''}
                onChange={(e) => setCompany(prev => ({ ...prev, email: e.target.value }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Logradouro / Endereço</label>
              <input
                type="text"
                value={company.address || ''}
                onChange={(e) => setCompany(prev => ({ ...prev, address: e.target.value }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="grid grid-cols-3 gap-3 sm:col-span-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bairro</label>
                <input
                  type="text"
                  value={company.neighborhood || ''}
                  onChange={(e) => setCompany(prev => ({ ...prev, neighborhood: e.target.value }))}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Cidade</label>
                <input
                  type="text"
                  value={company.city || ''}
                  onChange={(e) => setCompany(prev => ({ ...prev, city: e.target.value }))}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">UF</label>
                <input
                  type="text"
                  value={company.state || ''}
                  onChange={(e) => setCompany(prev => ({ ...prev, state: e.target.value }))}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-center font-bold"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Pricing & Business Rules */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Percent className="w-4 h-4 text-slate-700" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Parâmetros Padrão de Precificação & Orçamento
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Método de Precificação Padrão</label>
              <select
                value={settings.default_pricing_method || 'MARGIN'}
                onChange={(e) => setSettings(prev => ({ ...prev, default_pricing_method: e.target.value as CompanySettings['default_pricing_method'] }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              >
                <option value="MARGIN">Margem de Lucro (% sobre Preço)</option>
                <option value="MARKUP">Markup (Multiplicador sobre Custo)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Margem de Lucro Padrão (%)</label>
              <input
                type="number"
                min="5"
                max="80"
                value={settings.default_profit_margin || 35}
                onChange={(e) => setSettings(prev => ({ ...prev, default_profit_margin: Number(e.target.value) }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Fator de Markup Padrão</label>
              <input
                type="number"
                step="0.05"
                min="1.0"
                max="4.0"
                value={settings.default_markup_factor || 1.54}
                onChange={(e) => setSettings(prev => ({ ...prev, default_markup_factor: Number(e.target.value) }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Validade Padrão da Proposta (Dias)</label>
              <input
                type="number"
                min="1"
                max="60"
                value={settings.default_expiration_days || 15}
                onChange={(e) => setSettings(prev => ({ ...prev, default_expiration_days: Number(e.target.value) }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Taxa de Frete por km (R$/km)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={settings.default_freight_rate_per_km || 3.0}
                onChange={(e) => setSettings(prev => ({ ...prev, default_freight_rate_per_km: Number(e.target.value) }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Prazo Padrão de Entrega</label>
              <input
                type="text"
                value={settings.default_delivery_deadline || 'Até 10 dias úteis'}
                onChange={(e) => setSettings(prev => ({ ...prev, default_delivery_deadline: e.target.value }))}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Gravando Alterações...' : 'Salvar Todas as Configurações'}</span>
          </button>
        </div>
      </fieldset>
      </form>
    </div>
  );
};
