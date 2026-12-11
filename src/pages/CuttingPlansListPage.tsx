import React, { useEffect, useState } from 'react';
import { Scissors } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUi } from '../context/UiContext';
import { api } from '../services/api';
import type { CuttingPlan } from '../types';
import { pct } from '../cutting/units';
import { errorMessage, formatDate } from '../utils/formatters';

export const CuttingPlansListPage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useUi();
  const [plans, setPlans] = useState<CuttingPlan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let vivo = true;
    api
      .getCuttingPlans({ limit: 100 })
      .then((page) => vivo && setPlans(page.items))
      .catch((err) => toast('error', errorMessage(err)))
      .finally(() => vivo && setLoading(false));
    return () => {
      vivo = false;
    };
  }, [toast]);

  return (
    <div className="space-y-4">
      <h1 className="flex items-center gap-2 text-xl font-bold"><Scissors className="h-5 w-5" /> Planos de corte</h1>
      <div className="card divide-y divide-slate-100">
        {loading && <p className="p-4 text-sm text-slate-500">Carregando…</p>}
        {!loading && plans.length === 0 && <p className="p-4 text-sm text-slate-500">Nenhum plano salvo ainda. Abra um orçamento e use “Plano de corte”.</p>}
        {plans.map((p) => (
          <button key={p.quote_id} onClick={() => navigate(`/orcamentos/${p.quote_id}/plano-de-corte`)} className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left hover:bg-slate-50">
            <div>
              <div className="font-semibold">{p.customer_name ?? 'Cliente'}</div>
              <div className="text-xs text-slate-500">{p.quote_number} · atualizado em {formatDate(p.updated_at)}</div>
            </div>
            <div className="text-sm text-slate-600">{p.sheet_count} chapa(s) · {pct(p.utilization)}</div>
          </button>
        ))}
      </div>
    </div>
  );
};
