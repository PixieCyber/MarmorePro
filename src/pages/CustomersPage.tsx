import { useUi } from '../context/UiContext';
import { useLatestRequest } from '../hooks/useLatestRequest';
import React, { useState, useEffect } from 'react';
import { Search, Plus, Phone, Mail, MapPin, Edit, Trash2, Eye, X } from 'lucide-react';
import { api } from '../services/api';
import { Customer, Quote } from '../types';
import { formatCurrency, formatDate, getQuoteStatusBadge, errorMessage } from '../utils/formatters';

interface CustomersPageProps {
  onViewQuote: (quote: Quote) => void;
  onCreateQuoteForCustomer: (customerId: string) => void;
}

export const CustomersPage: React.FC<CustomersPageProps> = ({
  onViewQuote,
  onCreateQuoteForCustomer
}) => {
  const latest = useLatestRequest();
  const { toast, confirm: askConfirm } = useUi();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  
  // Details Modal
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  // Edit / Create Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Partial<Customer> | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchCustomers = async () => {
    const req = latest.start();
    try {
      setLoading(true);
      const res = await api.getCustomers({
        query: searchQuery || undefined,
        city: cityFilter || undefined
      });
      if (!latest.isCurrent(req)) return;
      setCustomers(res);
    } catch (err) {
      if (!latest.isCurrent(req)) return;
      toast('error', `Erro ao buscar clientes: ${errorMessage(err)}`);
    } finally {
      if (latest.isCurrent(req)) setLoading(false);
    }
  };

  // Recarrega ao trocar a cidade; a busca por texto só dispara ao enviar o formulário.
  useEffect(() => {
    fetchCustomers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityFilter]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCustomers();
  };

  const handleOpenDetails = async (id: string) => {
    try {
      const full = await api.getCustomer(id);
      setSelectedCustomer(full);
    } catch (err) {
      toast('error', `Erro ao carregar detalhes: ${errorMessage(err)}`);
    } finally {
    }
  };

  const handleOpenCreate = () => {
    setEditingCustomer({
      name: '',
      phone: '',
      whatsapp: '',
      email: '',
      document: '',
      address: '',
      number: '',
      complement: '',
      neighborhood: '',
      city: '',
      state: 'RJ',
      zip_code: '',
      notes: '',
      active: true
    });
    setEditModalOpen(true);
  };

  const handleOpenEdit = (customer: Customer) => {
    setEditingCustomer({ ...customer });
    setEditModalOpen(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer?.name?.trim()) {
      toast('error', 'Nome do cliente é obrigatório.');
      return;
    }
    try {
      setSaving(true);
      if (editingCustomer.id) {
        await api.updateCustomer(editingCustomer.id, editingCustomer);
      } else {
        await api.createCustomer(editingCustomer);
      }
      setEditModalOpen(false);
      setEditingCustomer(null);
      fetchCustomers();
    } catch (err) {
      toast('error', `Erro ao salvar cliente: ${errorMessage(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!(await askConfirm({ title: `Deseja realmente desativar/excluir o cliente "${name}"?`, danger: true }))) return;
    try {
      const res = await api.deleteCustomer(id);
      toast('success', res.message);
      fetchCustomers();
    } catch (err) {
      toast('error', `Erro ao excluir: ${errorMessage(err)}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Search */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Carteira de Clientes
            </h2>
            <p className="text-xs text-slate-500">
              Controle cadastral, histórico de propostas emitidas e endereço das obras
            </p>
          </div>

          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Cadastrar Cliente</span>
          </button>
        </div>

        <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por nome, telefone, e-mail ou CPF/CNPJ..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 text-slate-900"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer"
            >
              Pesquisar
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCityFilter('');
                fetchCustomers();
              }}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs rounded-lg transition-colors"
            >
              Limpar
            </button>
          </div>
        </form>
      </div>

      {/* Customers List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full p-12 text-center text-xs text-slate-500">
            Carregando clientes da marmoraria...
          </div>
        ) : customers.length === 0 ? (
          <div className="col-span-full p-12 text-center text-xs text-slate-500">
            Nenhum cliente cadastrado com os filtros informados.
          </div>
        ) : (
          customers.map((c) => (
            <div
              key={c.id}
              className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {c.name}
                    </h3>
                    {c.document && (
                      <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                        {c.document}
                      </p>
                    )}
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${c.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {c.active ? 'Ativo' : 'Inativo'}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600">
                  {c.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono">{c.phone}</span>
                    </div>
                  )}
                  {c.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{c.email}</span>
                    </div>
                  )}
                  {(c.address || c.city) && (
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">
                        {[c.address && [c.address, c.number].filter(Boolean).join(', '), c.city && `${c.city}${c.state ? '/' + c.state : ''}`].filter(Boolean).join(' - ') || 'Endereço não informado'}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleOpenDetails(c.id)}
                  className="text-xs font-semibold text-slate-700 hover:text-emerald-700 flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Histórico & Propostas</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleOpenEdit(c)}
                    title="Editar Cliente"
                    className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(c.id, c.name)}
                    title="Excluir Cliente"
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Customer Details & History Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">{selectedCustomer.name}</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  {selectedCustomer.document || 'Documento não cadastrado'} | Cadastrado em {formatDate(selectedCustomer.created_at)}
                </p>
              </div>
              <button onClick={() => setSelectedCustomer(null)} className="p-1.5 text-slate-400 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="text-[11px] text-slate-500">Total Propostas</div>
                <div className="text-base font-bold font-mono text-slate-900">
                  {selectedCustomer.stats?.total_quotes_count || 0}
                </div>
              </div>
              <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-200">
                <div className="text-[11px] text-emerald-700">Aprovadas</div>
                <div className="text-base font-bold font-mono text-emerald-800">
                  {selectedCustomer.stats?.approved_quotes_count || 0}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="text-[11px] text-slate-500">Total Orçado</div>
                <div className="text-sm font-bold font-mono text-slate-900">
                  {formatCurrency(selectedCustomer.stats?.total_quoted)}
                </div>
              </div>
              <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-200">
                <div className="text-[11px] text-emerald-700">Total Fechado</div>
                <div className="text-sm font-bold font-mono text-emerald-800">
                  {formatCurrency(selectedCustomer.stats?.total_approved)}
                </div>
              </div>
            </div>

            {/* Address & Contact info */}
            <div className="p-4 bg-slate-50/70 rounded-lg text-xs space-y-1.5 text-slate-700">
              <div><strong className="text-slate-900">Endereço da Obra: </strong>{[[selectedCustomer.address, selectedCustomer.number, selectedCustomer.complement].filter(Boolean).join(', '), selectedCustomer.neighborhood, selectedCustomer.city && `${selectedCustomer.city}${selectedCustomer.state ? '/' + selectedCustomer.state : ''}`].filter(Boolean).join(' - ') || 'Não informado'}</div>
              <div><strong className="text-slate-900">Telefone: </strong><span className="font-mono">{selectedCustomer.phone}</span> {selectedCustomer.whatsapp && `| WhatsApp: ${selectedCustomer.whatsapp}`}</div>
              {selectedCustomer.email && <div><strong className="text-slate-900">E-mail: </strong>{selectedCustomer.email}</div>}
              {selectedCustomer.notes && <div><strong className="text-slate-900">Anotações: </strong>{selectedCustomer.notes}</div>}
            </div>

            {/* Quotes History List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Histórico de Orçamentos do Cliente
                </h4>
                <button
                  onClick={() => {
                    const cid = selectedCustomer.id;
                    setSelectedCustomer(null);
                    onCreateQuoteForCustomer(cid);
                  }}
                  className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo Orçamento p/ Cliente</span>
                </button>
              </div>

              {(!selectedCustomer.quotes || selectedCustomer.quotes.length === 0) ? (
                <p className="text-xs text-slate-400 italic">Nenhum orçamento emitido para este cliente ainda.</p>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">Número</th>
                        <th className="py-2.5 px-3">Data</th>
                        <th className="py-2.5 px-3 text-right">Valor Final</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                        <th className="py-2.5 px-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedCustomer.quotes.map((q) => {
                        const badge = getQuoteStatusBadge(q.status);
                        return (
                          <tr key={q.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{q.quote_number}</td>
                            <td className="py-2.5 px-3 text-slate-500 font-mono">{formatDate(q.issue_date)}</td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">{formatCurrency(q.final_total)}</td>
                            <td className="py-2.5 px-3 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${badge.bg}`}>
                                {badge.label}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                onClick={() => {
                                  setSelectedCustomer(null);
                                  onViewQuote(q);
                                }}
                                className="text-xs font-semibold text-emerald-600 hover:text-emerald-800"
                              >
                                Ver Proposta
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => setSelectedCustomer(null)}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit / Create Customer Modal */}
      {editModalOpen && editingCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveCustomer} className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                {editingCustomer.id ? 'Editar Dados do Cliente' : 'Novo Cliente'}
              </h3>
              <button type="button" onClick={() => setEditModalOpen(false)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nome / Razão Social *</label>
                <input
                  type="text"
                  required
                  value={editingCustomer.name || ''}
                  onChange={(e) => setEditingCustomer(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  placeholder="Nome do cliente ou empresa"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">CPF ou CNPJ</label>
                  <input
                    type="text"
                    value={editingCustomer.document || ''}
                    onChange={(e) => setEditingCustomer(prev => ({ ...prev, document: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                    placeholder="000.000.000-00"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Telefone Principal</label>
                  <input
                    type="text"
                    value={editingCustomer.phone || ''}
                    onChange={(e) => setEditingCustomer(prev => ({ ...prev, phone: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                    placeholder="(21) 99999-9999"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">WhatsApp</label>
                  <input
                    type="text"
                    value={editingCustomer.whatsapp || ''}
                    onChange={(e) => setEditingCustomer(prev => ({ ...prev, whatsapp: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                    placeholder="(21) 99999-9999"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">E-mail</label>
                  <input
                    type="email"
                    value={editingCustomer.email || ''}
                    onChange={(e) => setEditingCustomer(prev => ({ ...prev, email: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    placeholder="cliente@email.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Endereço da Obra</label>
                  <input
                    type="text"
                    value={editingCustomer.address || ''}
                    onChange={(e) => setEditingCustomer(prev => ({ ...prev, address: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    placeholder="Rua / Avenida"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Número</label>
                  <input
                    type="text"
                    value={editingCustomer.number || ''}
                    onChange={(e) => setEditingCustomer(prev => ({ ...prev, number: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    placeholder="Ex: 266"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bairro</label>
                  <input
                    type="text"
                    value={editingCustomer.neighborhood || ''}
                    onChange={(e) => setEditingCustomer(prev => ({ ...prev, neighborhood: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    placeholder="Bairro"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cidade</label>
                  <input
                    type="text"
                    value={editingCustomer.city || ''}
                    onChange={(e) => setEditingCustomer(prev => ({ ...prev, city: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    placeholder="Cidade"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estado</label>
                  <input
                    type="text"
                    value={editingCustomer.state || 'RJ'}
                    onChange={(e) => setEditingCustomer(prev => ({ ...prev, state: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-center font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Observações Internas</label>
                <textarea
                  rows={2}
                  value={editingCustomer.notes || ''}
                  onChange={(e) => setEditingCustomer(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  placeholder="Informações adicionais sobre o cliente..."
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
              >
                {saving ? 'Gravando...' : 'Salvar Cliente'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
