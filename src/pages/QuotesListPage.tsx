import { useUi } from '../context/UiContext';
import { useLatestRequest } from '../hooks/useLatestRequest';
import { ExportButton } from '../components/ExportButton';
import React, { useEffect, useState } from 'react';
import { Search, Filter, Plus, Eye, Edit3, Copy, Trash2, RotateCcw } from 'lucide-react';
import { api } from '../services/api';
import { Quote, QuoteStatus } from '../types';
import { formatCurrency, formatDate, getQuoteStatusBadge, errorMessage } from '../utils/formatters';

interface QuotesListPageProps {
  onViewQuote: (quote: Quote) => void;
  onEditQuote: (quote: Quote) => void;
  onCreateQuote: () => void;
}

export const QuotesListPage: React.FC<QuotesListPageProps> = ({
  onViewQuote,
  onEditQuote,
  onCreateQuote
}) => {
  const latest = useLatestRequest();
  const { toast, confirm: askConfirm } = useUi();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('TODOS');
  const [statusModalQuote, setStatusModalQuote] = useState<Quote | null>(null);
  const [newStatus, setNewStatus] = useState<QuoteStatus>('APROVADO');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const res = await api.getQuotes({ query: searchQuery || undefined, status: statusFilter !== 'TODOS' ? (statusFilter as QuoteStatus) : undefined, cursor });
      setQuotes((prev) => [...prev, ...res.items]);
      setCursor(res.next_cursor);
    } catch (err) {
      toast('error', errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const fetchQuotes = async () => {
    const req = latest.start();
    try {
      setLoading(true);
      const res = await api.getQuotes({
        query: searchQuery || undefined,
        status: statusFilter !== 'TODOS' ? (statusFilter as QuoteStatus) : undefined
      });
      if (!latest.isCurrent(req)) return;
      setQuotes(res.items);
      setCursor(res.next_cursor);
    } catch (err) {
      if (!latest.isCurrent(req)) return;
      toast('error', `Erro ao buscar orçamentos: ${errorMessage(err)}`);
    } finally {
      if (latest.isCurrent(req)) setLoading(false);
    }
  };

  // Recarrega ao trocar o status; a busca por texto só dispara ao enviar o formulário.
  useEffect(() => {
    fetchQuotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchQuotes();
  };

  const handleDuplicate = async (quote: Quote) => {
    try {
      const duplicated = await api.duplicateQuote(quote.id);
      setActionMessage(`Orçamento duplicado com sucesso como ${duplicated.quote_number}!`);
      setTimeout(() => setActionMessage(null), 4000);
      fetchQuotes();
    } catch (err) {
      toast('error', `Erro ao duplicar orçamento: ${errorMessage(err)}`);
    }
  };

  const handleDelete = async (id: string, number: string) => {
    if (!(await askConfirm({ title: `Deseja realmente excluir o orçamento ${number}? Esta ação não pode ser desfeita.`, danger: true }))) return;
    try {
      await api.deleteQuote(id);
      setActionMessage(`Orçamento ${number} excluído com sucesso.`);
      setTimeout(() => setActionMessage(null), 4000);
      fetchQuotes();
    } catch (err) {
      toast('error', `Erro ao excluir: ${errorMessage(err)}`);
    }
  };

  const handleSaveStatus = async () => {
    if (!statusModalQuote) return;
    try {
      await api.updateQuoteStatus(statusModalQuote.id, newStatus);
      setStatusModalQuote(null);
      setActionMessage(`Status do orçamento ${statusModalQuote.quote_number} alterado para ${newStatus}!`);
      setTimeout(() => setActionMessage(null), 4000);
      fetchQuotes();
    } catch (err) {
      toast('error', `Erro ao alterar status: ${errorMessage(err)}`);
    }
  };

  const totalQuotesValue = quotes.reduce((acc, q) => acc + q.final_total, 0);

  return (
    <div className="space-y-6">
      {/* Action Notification Banner */}
      {actionMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-xl flex items-center justify-between shadow-xs">
          <span>{actionMessage}</span>
          <button onClick={() => setActionMessage(null)} className="text-emerald-600 hover:text-emerald-950 font-bold">✕</button>
        </div>
      )}

      {/* Top Header & Search Bar */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Orçamentos Cadastrados
            </h2>
            <p className="text-xs text-slate-500">
              Gerencie, filtre, duplique e altere os status das propostas da marmoraria
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <ExportButton onExport={() => api.exportQuotesCsv({ status: statusFilter !== 'TODOS' ? (statusFilter as QuoteStatus) : undefined })} />
          <button
            onClick={onCreateQuote}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Orçamento</span>
          </button>
          </div>
        </div>

        {/* Filters and Search form */}
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por número (ex: ORC-2026), cliente ou telefone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900"
            />
          </div>

          <div>
            <div className="relative">
              <Filter className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full pl-8 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900"
              >
                <option value="TODOS">Todos os Status</option>
                <option value="RASCUNHO">Rascunho</option>
                <option value="ENVIADO">Enviado</option>
                <option value="EM_ANALISE">Em Análise</option>
                <option value="APROVADO">Aprovado</option>
                <option value="RECUSADO">Recusado</option>
                <option value="EXPIRADO">Expirado</option>
                <option value="CONCLUIDO">Concluído</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer"
            >
              Filtrar
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('TODOS');
                fetchQuotes();
              }}
              title="Limpar Filtros"
              className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Summary Badges */}
        <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
          <div>
            Exibindo <span className="font-semibold text-slate-800">{quotes.length}</span> propostas encontradas
          </div>
          <div>
            Volume Total Filtrado: <span className="font-mono font-bold text-slate-900">{formatCurrency(totalQuotesValue)}</span>
          </div>
        </div>
      </div>

      {/* Quotes Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="w-7 h-7 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
            <p className="text-xs text-slate-500 mt-2">Carregando orçamentos...</p>
          </div>
        ) : quotes.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <p className="text-sm font-medium text-slate-700">Nenhum orçamento encontrado com os filtros aplicados.</p>
            <p className="text-xs mt-1">Crie um novo orçamento ou ajuste os parâmetros de busca.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/75 text-slate-600 font-semibold border-b border-slate-200">
                  <th className="py-3 px-4">Número</th>
                  <th className="py-3 px-4">Cliente & Contato</th>
                  <th className="py-3 px-4">Data Emissão</th>
                  <th className="py-3 px-4">Validade</th>
                  <th className="py-3 px-4 text-center">Itens</th>
                  <th className="py-3 px-4 text-right">Custo Total</th>
                  <th className="py-3 px-4 text-right">Preço Final</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {quotes.map((q) => {
                  const badge = getQuoteStatusBadge(q.status);
                  return (
                    <tr key={q.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {q.quote_number}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{q.customer?.name}</div>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                          {q.customer?.phone || q.customer?.document || '-'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-mono">
                        {formatDate(q.issue_date)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-mono">
                        {formatDate(q.expiration_date)}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono">
                        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700 font-medium">
                          {q.items_count ?? q.items?.length ?? 0}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-slate-600">
                        {formatCurrency(q.total_cost)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-950">
                        {formatCurrency(q.final_total)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => {
                            setStatusModalQuote(q);
                            setNewStatus(q.status);
                          }}
                          title="Clique para alterar status"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${badge.bg} cursor-pointer hover:opacity-85 transition-opacity`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}></span>
                          {badge.label}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => onViewQuote(q)}
                            title="Visualizar Proposta / Impressão"
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onEditQuote(q)}
                            title="Editar Orçamento"
                            className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDuplicate(q)}
                            title="Duplicar Orçamento"
                            className="p-1.5 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(q.id, q.quote_number)}
                            title="Excluir Orçamento"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {cursor && !loading && (
          <div className="border-t border-slate-100 p-3 text-center">
            <button onClick={loadMore} disabled={loadingMore} className="btn-secondary !py-1.5 text-xs">{loadingMore ? 'Carregando…' : 'Carregar mais orçamentos'}</button>
          </div>
        )}
      </div>

      {/* Status Changer Modal */}
      {statusModalQuote && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl border border-slate-200">
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              Alterar Status da Proposta
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Orçamento <strong className="text-slate-900">{statusModalQuote.quote_number}</strong> ({statusModalQuote.customer?.name})
            </p>

            <div className="mt-4 space-y-2">
              <label className="text-xs font-semibold text-slate-700">Novo Status:</label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as QuoteStatus)}
                className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
              >
                <option value="RASCUNHO">Rascunho</option>
                <option value="ENVIADO">Enviado</option>
                <option value="EM_ANALISE">Em Análise</option>
                <option value="APROVADO">Aprovado</option>
                <option value="RECUSADO">Recusado</option>
                <option value="EXPIRADO">Expirado</option>
                <option value="CANCELADO">Cancelado</option>
                <option value="CONCLUIDO">Concluído</option>
              </select>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusModalQuote(null)}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveStatus}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
              >
                Salvar Status
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
