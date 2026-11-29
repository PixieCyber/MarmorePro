import { useLatestRequest } from '../hooks/useLatestRequest';
import { MonthlyChart } from '../components/MonthlyChart';
import React, { useEffect, useState } from 'react';
import { 
  FileText, 
  CheckCircle2, 
  Clock, 
  XCircle, 
  TrendingUp, 
  DollarSign, 
  Percent, 
  Layers, 
  Eye, 
  Printer, 
  ArrowUpRight,
  Plus
} from 'lucide-react';
import { api, DashboardData } from '../services/api';
import { marbleUrl } from '../assets';
import { Quote } from '../types';
import { formatCurrency, formatDate, getQuoteStatusBadge, errorMessage } from '../utils/formatters';

interface DashboardPageProps {
  onViewQuote: (quote: Quote) => void;
  onCreateQuote: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onViewQuote, onCreateQuote }) => {
  const latest = useLatestRequest();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DashboardData | null>(null);
  const [months, setMonths] = useState(12);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = async () => {
    const req = latest.start();
    try {
      setLoading(true);
      setError(null);
      const res = await api.getDashboard(months);
      if (!latest.isCurrent(req)) return;
      setData(res);
    } catch (err) {
      if (!latest.isCurrent(req)) return;
      setError(errorMessage(err));
    } finally {
      if (latest.isCurrent(req)) setLoading(false);
    }
  };

  // Recarrega ao trocar o período.
  useEffect(() => {
    fetchDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [months]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-2">
          <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-slate-500 font-medium">Carregando indicadores da marmoraria...</p>
        </div>
      </div>
    );
  }

  const cards = data?.cards;
  if (error) return <div role="alert" className="card p-8 text-center text-sm text-rose-700">{error}</div>;

  return (
    <div className="space-y-6">
      {/* Top Banner / Hero */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-6 sm:p-8 shadow-sm">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            Visão Geral em Tempo Real
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Gestão & Formação de Preço para Marmoraria
          </h2>
          <p className="text-slate-300 text-xs sm:text-sm mt-2 leading-relaxed">
            Acompanhe o faturamento, conversão de propostas, custos de pedras, acabamentos, recortes e rentabilidade líquida por metro quadrado.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={onCreateQuote}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Novo Orçamento</span>
            </button>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300">
              Período
              <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className="rounded-lg border border-slate-600 bg-slate-800 px-2 py-2 text-xs text-white">
                <option value={1}>Este mês</option>
                <option value={3}>Últimos 3 meses</option>
                <option value={6}>Últimos 6 meses</option>
                <option value={12}>Últimos 12 meses</option>
              </select>
            </label>
          </div>
        </div>
        <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-15 pointer-events-none hidden md:block">
          <img 
            src={marbleUrl} 
            alt="Marmoraria" 
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Quoted */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Orçado</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono text-slate-900">
              {formatCurrency(cards?.total_quoted_value)}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span>{cards?.total_quotes || 0} orçamentos emitidos</span>
          </div>
        </div>

        {/* Approved Value */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Valor Aprovado</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono text-emerald-700">
              {formatCurrency(cards?.approved_value)}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-emerald-600 font-medium">
            <span>{cards?.approved_quotes || 0} orçamentos fechados</span>
          </div>
        </div>

        {/* Total Cost */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Custos Totais (Pedra+Serv)</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono text-slate-900">
              {formatCurrency(cards?.total_cost)}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span>Matéria-prima, cortes e mão de obra</span>
          </div>
        </div>

        {/* Estimated Profit */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Lucro Bruto Estimado</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono text-blue-700">
              {formatCurrency(cards?.estimated_profit)}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-blue-600 font-medium">
            <span>{cards && cards.approved_value > 0 ? `Margem de ${Math.round((cards.estimated_profit / cards.approved_value) * 100)}% sobre o aprovado` : 'Sem orçamentos aprovados no período'}</span>
          </div>
        </div>
      </div>

      {/* Secondary Status Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-3 rounded-lg border border-slate-200 flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs text-slate-500">Total Propostas</div>
            <div className="text-base font-bold font-mono text-slate-900">{cards?.total_quotes}</div>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-slate-200 flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs text-slate-500">Em Negociação</div>
            <div className="text-base font-bold font-mono text-amber-700">{cards?.open_quotes}</div>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-slate-200 flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs text-slate-500">Aprovados</div>
            <div className="text-base font-bold font-mono text-emerald-700">{cards?.approved_quotes}</div>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-slate-200 flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <XCircle className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs text-slate-500">Recusados</div>
            <div className="text-base font-bold font-mono text-rose-700">{cards?.rejected_quotes}</div>
          </div>
        </div>
      </div>

      {/* Analytics: Top Materials & Top Services */}
      <section className="card p-5" aria-labelledby="evolucao-mensal">
        <div className="mb-3">
          <h3 id="evolucao-mensal" className="text-xs font-bold uppercase tracking-wider text-slate-800">Evolução mensal</h3>
          <p className="text-[11px] text-slate-500">Valor orçado, aprovado e lucro estimado por mês de emissão</p>
        </div>
        <MonthlyChart data={data?.charts.monthly || []} />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Materials by Area */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Mármores & Granitos Mais Vendidos (m²)
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">Ranking por volume</span>
          </div>

          <div className="mt-4 space-y-3">
            {(data?.charts.top_materials || []).map((mat, i) => {
              const maxArea = Math.max(...(data?.charts.top_materials.map(m => m.area) || [1]));
              const pct = Math.max(10, Math.round((mat.area / (maxArea || 1)) * 100));
              return (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800">{mat.name}</span>
                    <span className="font-mono font-medium text-slate-600">{mat.area} m²</span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-emerald-600 rounded-full transition-all duration-500" 
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Services & Cuts */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Serviços & Recortes Mais Demandados
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">Recortes e Furos</span>
          </div>

          <div className="mt-4 space-y-3">
            {(data?.charts.top_services || []).map((srv, i) => {
              const maxCount = Math.max(...(data?.charts.top_services.map(s => s.count) || [1]));
              const pct = Math.max(10, Math.round((srv.count / (maxCount || 1)) * 100));
              return (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800">{srv.name}</span>
                    <span className="font-mono font-medium text-slate-600">{srv.count} execuções</span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-blue-600 rounded-full transition-all duration-500" 
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Quotes Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              Orçamentos Recentes
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Últimas propostas elaboradas na marmoraria
            </p>
          </div>
          <button
            onClick={onCreateQuote}
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 cursor-pointer"
          >
            <span>Ver todos</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/75 text-slate-600 font-semibold border-b border-slate-200">
                <th className="py-3 px-4">Número</th>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Data Emissão</th>
                <th className="py-3 px-4 text-center">Itens</th>
                <th className="py-3 px-4 text-right">Valor Final</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {data?.recent_quotes?.map((q) => {
                const badge = getQuoteStatusBadge(q.status);
                return (
                  <tr key={q.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {q.quote_number}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {q.customer?.name || 'Cliente'}
                    </td>
                    <td className="py-3 px-4 text-slate-500 font-mono">
                      {formatDate(q.issue_date)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono">
                      {q.items_count ?? q.items?.length ?? 0}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(q.final_total)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${badge.bg}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}></span>
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onViewQuote(q)}
                          title="Visualizar Proposta"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onViewQuote(q)}
                          title="Imprimir / PDF"
                          className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
