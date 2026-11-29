import { useUi } from '../context/UiContext';
import { useLatestRequest } from '../hooks/useLatestRequest';
import { ExportButton } from '../components/ExportButton';
import React, { useState, useEffect } from 'react';
import { CheckCircle2, Clock, AlertTriangle, Filter } from 'lucide-react';
import { api, FinanceOverview } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate, localDateIso, errorMessage } from '../utils/formatters';

export const FinancePage: React.FC = () => {
  const latest = useLatestRequest();
  const { toast } = useUi();
  const { can } = useAuth();
  const [payments, setPayments] = useState<FinanceOverview['payments']>([]);
  const [monthly, setMonthly] = useState<FinanceOverview['monthly']>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [summary, setSummary] = useState<FinanceOverview['summary']>({ total_received: 0, total_pending: 0, total_overdue: 0, count_received: 0, count_pending: 0, count_overdue: 0 });
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('TODOS');

  const fetchFinance = async () => {
    const req = latest.start();
    try {
      setLoading(true);
      const res = await api.getFinance();
      if (!latest.isCurrent(req)) return;
      setPayments(res.payments);
      setSummary(res.summary);
      setMonthly(res.monthly);
      setCursor(res.next_cursor);
    } catch (err) {
      if (!latest.isCurrent(req)) return;
      toast('error', `Erro ao buscar financeiro: ${errorMessage(err)}`);
    } finally {
      if (latest.isCurrent(req)) setLoading(false);
    }
  };

  // Carrega uma única vez ao abrir a tela.
  useEffect(() => {
    fetchFinance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const res = await api.getFinance({ cursor });
      setPayments((prev) => [...prev, ...res.payments]);
      setCursor(res.next_cursor);
    } catch (err) {
      toast('error', errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleMarkAsPaid = async (paymentId: string) => {
    const today = localDateIso(0);
    try {
      await api.updatePaymentStatus(paymentId, 'PAGO', today);
      fetchFinance();
    } catch (err) {
      toast('error', `Erro ao atualizar pagamento: ${errorMessage(err)}`);
    }
  };

  const filteredPayments = payments.filter(p => {
    if (filterStatus === 'TODOS') return true;
    return p.display_status === filterStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Controle Financeiro & Contas a Receber
          </h2>
          <p className="text-xs text-slate-500">
            Acompanhamento de sinais, parcelas em aberto, recebimentos confirmados e inadimplência
          </p>
        </div>
        <ExportButton onExport={() => api.exportFinanceCsv({ status: filterStatus !== 'TODOS' ? filterStatus : undefined })} />
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Já Recebido</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-emerald-700">
            {formatCurrency(summary.total_received)}
          </div>
          <p className="text-[11px] text-emerald-600 font-medium mt-1">Sinais e parcelas liquidadas</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Previsão a Receber</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-blue-700">
            {formatCurrency(summary.total_pending)}
          </div>
          <p className="text-[11px] text-blue-600 font-medium mt-1">Parcelas dentro do vencimento</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Valores em Atraso</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-rose-700">
            {formatCurrency(summary.total_overdue)}
          </div>
          <p className="text-[11px] text-rose-600 font-medium mt-1">Necessitam cobrança</p>
        </div>
      </div>

      {/* Payments Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Listagem de Parcelas & Cronograma de Entregas
          </h3>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-slate-700"
            >
              <option value="TODOS">Todas as Situações</option>
              <option value="PENDENTE">A vencer</option>
              <option value="ATRASADO">Atrasadas</option>
              <option value="PAGO">Pagas / Recebidas</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500">Carregando parcelas...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/75 text-slate-600 font-semibold border-b border-slate-200">
                  <th className="py-3 px-4">Orçamento</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Descrição da Parcela</th>
                  <th className="py-3 px-4 text-center">Vencimento</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredPayments.map((p) => {
                  const isPaid = p.status === 'PAGO';
                  const isLate = p.display_status === 'ATRASADO';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.quote_number}</td>
                      <td className="py-3 px-4 font-medium text-slate-800">{p.customer_name}</td>
                      <td className="py-3 px-4 text-slate-600">{p.description} ({p.percentage}%)</td>
                      <td className={`py-3 px-4 text-center font-mono ${isLate ? 'text-rose-600 font-bold' : 'text-slate-600'}`}>
                        {formatDate(p.due_date)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(p.amount)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          isPaid ? 'bg-emerald-50 text-emerald-700' : isLate ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
                        }`}>
                          {isPaid ? `Pago (${formatDate(p.paid_date)})` : isLate ? 'Atrasado' : 'A Vencer'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!isPaid && can('payments:write') && (
                          <button
                            onClick={() => handleMarkAsPaid(p.id!)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-md shadow-xs transition-colors cursor-pointer"
                          >
                            Dar Baixa
                          </button>
                        )}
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
            <button onClick={loadMore} disabled={loadingMore} className="btn-secondary !py-1.5 text-xs">{loadingMore ? 'Carregando…' : 'Carregar mais parcelas'}</button>
          </div>
        )}
      </div>

      {monthly.length > 0 && (
        <div className="card p-5">
          <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-800">Previsto x recebido por mês (últimos 12 meses)</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-xs">
              <thead><tr className="text-slate-500"><th className="py-2 pr-4">Mês</th><th className="py-2 pr-4 text-right">Previsto</th><th className="py-2 pr-4 text-right">Recebido</th><th className="w-1/3 py-2">Realizado</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {monthly.map((m) => {
                  const pct = m.expected > 0 ? Math.min(100, Math.round((m.received / m.expected) * 100)) : 0;
                  return (
                    <tr key={m.month}>
                      <td className="py-2 pr-4 font-mono">{m.month}</td>
                      <td className="py-2 pr-4 text-right font-mono">{formatCurrency(m.expected)}</td>
                      <td className="py-2 pr-4 text-right font-mono text-emerald-700">{formatCurrency(m.received)}</td>
                      <td className="py-2"><div className="h-2 rounded-full bg-slate-100" role="img" aria-label={`${pct}% recebido`}><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
