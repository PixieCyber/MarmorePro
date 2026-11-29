import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

export interface PlanRow {
  id?: string;
  description: string;
  percentage: number;
  due_date: string;
  /** Parcelas já pagas não podem ser alteradas nem removidas. */
  locked?: boolean;
  /** Valor exato original (enviado no lugar do percentual nas parcelas travadas). */
  amount?: number;
}

interface Props {
  enabled: boolean;
  onToggle: (v: boolean) => void;
  rows: PlanRow[];
  onChange: (rows: PlanRow[]) => void;
  total: number;
  issueDate: string;
}

const addDays = (iso: string, days: number) => {
  const [y, m, day] = iso.split('-').map(Number);
  const d = new Date(y, m - 1, day + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const planSum = (rows: PlanRow[]) => Math.round(rows.reduce((a, r) => a + (Number(r.percentage) || 0), 0) * 100) / 100;

/** Plano de pagamento do orçamento: sinal + parcelas. Sem personalização, o servidor gera 50% de sinal + 50% na entrega. */
export const PaymentPlan: React.FC<Props> = ({ enabled, onToggle, rows, onChange, total, issueDate }) => {
  const sum = planSum(rows);
  const ok = Math.abs(sum - 100) < 0.005;

  const set = (i: number, patch: Partial<PlanRow>) => onChange(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const preset = (n: number) => {
    const each = Math.floor((10000 / n)) / 100;
    onChange(
      Array.from({ length: n }, (_, i) => ({
        description: i === 0 ? 'Sinal' : `Parcela ${i + 1}/${n}`,
        percentage: i === n - 1 ? Math.round((100 - each * (n - 1)) * 100) / 100 : each,
        due_date: addDays(issueDate, i * 30)
      }))
    );
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Plano de pagamento</h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {enabled ? 'Defina sinal e parcelas. A soma deve fechar em 100%.' : 'Padrão: 50% de sinal + 50% na entrega.'}
          </p>
        </div>
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
          <input type="checkbox" checked={enabled} onChange={(e) => onToggle(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
          Personalizar
        </label>
      </div>

      {enabled && (
        <>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 6].map((n) => (
              <button key={n} type="button" onClick={() => preset(n)} className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50">
                {n === 1 ? 'À vista' : `${n}x`}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={r.id ?? i} className="grid grid-cols-12 items-end gap-2 rounded-lg bg-slate-50 p-2">
                <div className="col-span-12 sm:col-span-5">
                  <label className="label">Descrição</label>
                  <input className="field !py-1.5" value={r.description} disabled={r.locked} onChange={(e) => set(i, { description: e.target.value })} />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="label">%</label>
                  <input type="number" min={0} max={100} step="0.01" className="field !py-1.5" value={r.percentage} disabled={r.locked} onChange={(e) => set(i, { percentage: Number(e.target.value) })} />
                </div>
                <div className="col-span-6 sm:col-span-3">
                  <label className="label">Vencimento</label>
                  <input type="date" className="field !py-1.5" value={r.due_date} disabled={r.locked} onChange={(e) => set(i, { due_date: e.target.value })} />
                </div>
                <div className="col-span-2 flex items-center justify-between sm:col-span-2">
                  <span className="hidden font-mono text-[11px] text-slate-500 sm:inline">{formatCurrency((total * (r.percentage || 0)) / 100)}</span>
                  {r.locked ? (
                    <span className="text-[10px] font-semibold text-emerald-700">Pago</span>
                  ) : (
                    <button type="button" aria-label="Remover parcela" onClick={() => onChange(rows.filter((_, idx) => idx !== i))} className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <button type="button" className="btn-secondary !min-h-8 !px-3 !py-1.5 text-xs" onClick={() => onChange([...rows, { description: `Parcela ${rows.length + 1}`, percentage: 0, due_date: addDays(issueDate, rows.length * 30) }])}>
              <Plus className="h-3.5 w-3.5" /> Adicionar parcela
            </button>
            <span className={`text-xs font-semibold ${ok ? 'text-emerald-700' : 'text-rose-600'}`}>Soma: {sum}%</span>
          </div>
        </>
      )}
    </div>
  );
};
