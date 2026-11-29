import { useUi } from '../context/UiContext';
import { useLatestRequest } from '../hooks/useLatestRequest';
import React, { useState, useEffect } from 'react';
import { Layers, Sparkles, Wrench, Plus, Edit3, Trash2, Search } from 'lucide-react';
import { api } from '../services/api';
import { Material, Finish, ServiceItem } from '../types';
import { formatCurrency, errorMessage } from '../utils/formatters';

interface CatalogsPageProps {
  initialTab?: 'materials' | 'finishes' | 'services';
}

/** Campos editáveis de material, acabamento ou serviço (formulário único). */
type EditingItem = Partial<Material & Finish & ServiceItem>;

export const CatalogsPage: React.FC<CatalogsPageProps> = ({ initialTab = 'materials' }) => {
  const latest = useLatestRequest();
  const { toast, confirm: askConfirm } = useUi();
  const [activeTab, setActiveTab] = useState<'materials' | 'finishes' | 'services'>(initialTab);
  
  const [materials, setMaterials] = useState<Material[]>([]);
  const [finishes, setFinishes] = useState<Finish[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Item Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EditingItem | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    const req = latest.start();
    try {
      setLoading(true);
      const [m, f, s] = await Promise.all([
        api.getMaterials(false),
        api.getFinishes(false),
        api.getServices(false)
      ]);
      if (!latest.isCurrent(req)) return;
      setMaterials(m);
      setFinishes(f);
      setServices(s);
    } catch (err) {
      if (!latest.isCurrent(req)) return;
      toast('error', `Erro ao carregar catálogos: ${errorMessage(err)}`);
    } finally {
      if (latest.isCurrent(req)) setLoading(false);
    }
  };

  // Carrega uma única vez ao abrir a tela.
  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenCreate = () => {
    if (activeTab === 'materials') {
      setEditingItem({ name: '', description: '', price_per_m2: 0, active: true });
    } else if (activeTab === 'finishes') {
      setEditingItem({ name: '', pricing_type: 'POR_METRO', price: 0, unit: 'm', active: true });
    } else {
      setEditingItem({ name: '', description: '', pricing_type: 'POR_UNIDADE', price: 0, unit: 'un', active: true });
    }
    setModalOpen(true);
  };

  const handleOpenEdit = (item: EditingItem) => {
    setEditingItem({ ...item });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    try {
      setSaving(true);
      if (activeTab === 'materials') {
        if (editingItem.id) {
          await api.updateMaterial(editingItem.id, editingItem);
        } else {
          await api.createMaterial(editingItem);
        }
      } else if (activeTab === 'finishes') {
        if (editingItem.id) {
          await api.updateFinish(editingItem.id, editingItem);
        } else {
          await api.createFinish(editingItem);
        }
      } else {
        if (editingItem.id) {
          await api.updateService(editingItem.id, editingItem);
        } else {
          await api.createService(editingItem);
        }
      }
      setModalOpen(false);
      setEditingItem(null);
      fetchData();
    } catch (err) {
      toast('error', `Erro ao salvar: ${errorMessage(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!(await askConfirm({ title: `Deseja realmente excluir "${name}"?`, danger: true }))) return;
    try {
      if (activeTab === 'materials') await api.deleteMaterial(id);
      else if (activeTab === 'finishes') await api.deleteFinish(id);
      else await api.deleteService(id);
      fetchData();
    } catch (err) {
      toast('error', `Erro ao excluir: ${errorMessage(err)}`);
    }
  };

  // Filtered views
  const filteredMaterials = materials.filter(m => 
    m.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    m.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredFinishes = finishes.filter(f => 
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredServices = services.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    s.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Top Header & Tab Controls */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Catálogo de Materiais, Acabamentos & Serviços
            </h2>
            <p className="text-xs text-slate-500">
              Tabelas de preços de pedras por m², tipos de acabamentos e serviços de recorte/instalação
            </p>
          </div>

          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>
              {activeTab === 'materials' ? 'Novo Material' : activeTab === 'finishes' ? 'Novo Acabamento' : 'Novo Serviço'}
            </span>
          </button>
        </div>

        {/* Catalog Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            onClick={() => setActiveTab('materials')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'materials' 
                ? 'bg-slate-900 text-white shadow-xs' 
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Mármores & Granitos ({materials.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('finishes')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'finishes' 
                ? 'bg-slate-900 text-white shadow-xs' 
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Acabamentos & Bordas ({finishes.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('services')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'services' 
                ? 'bg-slate-900 text-white shadow-xs' 
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span>Serviços & Recortes ({services.length})</span>
          </button>
        </div>

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nome ou descrição..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
          />
        </div>
      </div>

      {/* Tables Content */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500">Carregando itens do catálogo...</div>
        ) : activeTab === 'materials' ? (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/75 text-slate-600 font-semibold border-b border-slate-200">
                <th className="py-3 px-4">Nome do Mármore / Granito</th>
                <th className="py-3 px-4">Descrição / Características</th>
                <th className="py-3 px-4 text-right">Preço por m²</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredMaterials.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-bold text-slate-900">{m.name}</td>
                  <td className="py-3 px-4 text-slate-500 max-w-sm truncate">{m.description || '-'}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">{formatCurrency(m.price_per_m2)} / m²</td>
                  <td className="py-3 px-4 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${m.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {m.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => handleOpenEdit(m)} className="p-1.5 text-slate-500 hover:text-blue-600 rounded-md">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(m.id, m.name)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : activeTab === 'finishes' ? (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/75 text-slate-600 font-semibold border-b border-slate-200">
                <th className="py-3 px-4">Nome do Acabamento</th>
                <th className="py-3 px-4">Tipo de Cobrança</th>
                <th className="py-3 px-4 text-right">Preço Unitário</th>
                <th className="py-3 px-4 text-center">Unidade</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredFinishes.map((f) => (
                <tr key={f.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-bold text-slate-900">{f.name}</td>
                  <td className="py-3 px-4 text-slate-600 font-mono text-[11px]">{f.pricing_type}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">{formatCurrency(f.price)}</td>
                  <td className="py-3 px-4 text-center font-mono text-slate-600">{f.unit}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => handleOpenEdit(f)} className="p-1.5 text-slate-500 hover:text-blue-600 rounded-md">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(f.id, f.name)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/75 text-slate-600 font-semibold border-b border-slate-200">
                <th className="py-3 px-4">Nome do Serviço / Recorte</th>
                <th className="py-3 px-4">Descrição</th>
                <th className="py-3 px-4">Tipo de Cobrança</th>
                <th className="py-3 px-4 text-right">Preço</th>
                <th className="py-3 px-4 text-center">Unidade</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredServices.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-bold text-slate-900">{s.name}</td>
                  <td className="py-3 px-4 text-slate-500 max-w-sm truncate">{s.description || '-'}</td>
                  <td className="py-3 px-4 text-slate-600 font-mono text-[11px]">{s.pricing_type}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">{formatCurrency(s.price)}</td>
                  <td className="py-3 px-4 text-center font-mono text-slate-600">{s.unit}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => handleOpenEdit(s)} className="p-1.5 text-slate-500 hover:text-blue-600 rounded-md">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(s.id, s.name)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Edit / Create Item Modal */}
      {modalOpen && editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                {editingItem.id ? 'Editar Item' : 'Novo Cadastro no Catálogo'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nome / Descrição do Item *</label>
                <input
                  type="text"
                  required
                  value={editingItem.name || ''}
                  onChange={(e) => setEditingItem((prev: EditingItem | null) => ({ ...prev, name: e.target.value }))}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  placeholder="Nome do item"
                />
              </div>

              {activeTab === 'materials' ? (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Preço de Custo / Venda por m² (R$) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={editingItem.price_per_m2 || 0}
                      onChange={(e) => setEditingItem((prev: EditingItem | null) => ({ ...prev, price_per_m2: Number(e.target.value) }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Descrição Comercial</label>
                    <textarea
                      rows={2}
                      value={editingItem.description || ''}
                      onChange={(e) => setEditingItem((prev: EditingItem | null) => ({ ...prev, description: e.target.value }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tipo de Cobrança</label>
                      <select
                        value={editingItem.pricing_type || 'POR_UNIDADE'}
                        onChange={(e) => setEditingItem((prev: EditingItem | null) => ({ ...prev, pricing_type: e.target.value as EditingItem['pricing_type'] }))}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                      >
                        <option value="POR_METRO">Por Metro Linear (m)</option>
                        <option value="POR_M2">Por Metro Quadrado (m²)</option>
                        <option value="POR_UNIDADE">Por Unidade (un)</option>
                        <option value="FIXO">Valor Fixo</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Unidade de Medida</label>
                      <input
                        type="text"
                        value={editingItem.unit || 'm'}
                        onChange={(e) => setEditingItem((prev: EditingItem | null) => ({ ...prev, unit: e.target.value }))}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Preço Unitário (R$) *</label>
                    <input
                      type="number"
                      step="0.50"
                      min="0"
                      required
                      value={editingItem.price || 0}
                      onChange={(e) => setEditingItem((prev: EditingItem | null) => ({ ...prev, price: Number(e.target.value) }))}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                    />
                  </div>

                  {activeTab === 'services' && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Descrição do Serviço</label>
                      <textarea
                        rows={2}
                        value={editingItem.description || ''}
                        onChange={(e) => setEditingItem((prev: EditingItem | null) => ({ ...prev, description: e.target.value }))}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
              >
                {saving ? 'Gravando...' : 'Salvar Item'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
