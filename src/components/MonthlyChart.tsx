import React, { useMemo, useRef, useState } from 'react';
import { formatCurrency } from '../utils/formatters';

export interface MonthlyPoint {
  month: string; // AAAA-MM
  quotes: number;
  quoted: number;
  revenue: number;
  profit: number;
}

/**
 * Evolução mensal em linhas (uma única escala em R$).
 * Cores: slots 1–3 da paleta categórica validada (azul, laranja, água-marinha), em ordem fixa.
 * Identidade nunca só por cor: legenda + marcadores de formatos diferentes + tabela alternativa.
 */
const SERIES = [
  { key: 'quoted', label: 'Orçado', color: '#257de0', shape: 'circle' },
  { key: 'revenue', label: 'Aprovado', color: '#f47230', shape: 'square' },
  { key: 'profit', label: 'Lucro estimado', color: '#00b894', shape: 'diamond' }
] as const;

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1] ?? m.slice(5, 7)}/${m.slice(2, 4)}`;

/** Eixo "redondo": 1, 2, 2,5, 5 × 10^n. */
function niceMax(v: number): number {
  if (v <= 0) return 100;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp;
}
const compact = (v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1).replace('.', ',')} mi` : v >= 1000 ? `${Math.round(v / 1000)} mil` : String(Math.round(v)));

const Marker: React.FC<{ shape: string; x: number; y: number; color: string; r?: number }> = ({ shape, x, y, color, r = 4.5 }) => {
  const common = { fill: color, stroke: '#ffffff', strokeWidth: 2 };
  if (shape === 'square') return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} rx={1} {...common} />;
  if (shape === 'diamond') return <path d={`M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z`} {...common} />;
  return <circle cx={x} cy={y} r={r} {...common} />;
};

export const MonthlyChart: React.FC<{ data: MonthlyPoint[] }> = ({ data }) => {
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  const W = 720, H = 260, PL = 52, PR = 16, PT = 12, PB = 30;
  const iw = W - PL - PR, ih = H - PT - PB;

  const { max, xs, ticks } = useMemo(() => {
    const m = niceMax(Math.max(0, ...data.flatMap((d) => [d.quoted, d.revenue, d.profit])));
    const step = data.length > 1 ? iw / (data.length - 1) : 0;
    return { max: m, xs: data.map((_, i) => (data.length > 1 ? PL + i * step : PL + iw / 2)), ticks: [0, 0.25, 0.5, 0.75, 1].map((t) => t * m) };
  }, [data, iw]);
  const y = (v: number) => PT + ih - (v / max) * ih;

  if (data.length === 0 || data.every((d) => d.quoted === 0 && d.revenue === 0 && d.profit === 0)) {
    return <p className="py-10 text-center text-sm text-slate-500">Ainda não há orçamentos no período para montar o gráfico.</p>;
  }

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    xs.forEach((x, i) => { if (Math.abs(x - px) < Math.abs(xs[best] - px)) best = i; });
    setHover(best);
  };

  const tip = hover !== null ? data[hover] : null;
  const tipLeftPct = hover !== null ? (xs[hover] / W) * 100 : 0;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700" aria-label="Legenda">
          {SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <svg width="14" height="14" aria-hidden><Marker shape={s.shape} x={7} y={7} color={s.color} r={4} /></svg>
              {s.label}
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setShowTable((v) => !v)} className="text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900">
          {showTable ? 'Ver gráfico' : 'Ver como tabela'}
        </button>
      </div>

      {showTable ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-xs">
            <caption className="sr-only">Evolução mensal de orçado, aprovado e lucro estimado</caption>
            <thead className="text-slate-500"><tr><th className="py-2 pr-3">Mês</th><th className="py-2 pr-3 text-right">Orçamentos</th>{SERIES.map((s) => <th key={s.key} className="py-2 pr-3 text-right">{s.label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((d) => (
                <tr key={d.month}><td className="py-2 pr-3 font-mono">{monthLabel(d.month)}</td><td className="py-2 pr-3 text-right font-mono">{d.quotes}</td>
                  {SERIES.map((s) => <td key={s.key} className="py-2 pr-3 text-right font-mono">{formatCurrency(d[s.key])}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={wrap} className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full touch-pan-y" role="img" aria-label="Gráfico de linhas: orçado, aprovado e lucro estimado por mês. Use a opção Ver como tabela para os valores exatos."
            onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} />
                <text x={PL - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#64748b">{compact(t)}</text>
              </g>
            ))}
            {data.map((d, i) => (i % Math.ceil(data.length / 8) === 0 || i === data.length - 1) && (
              <text key={d.month} x={xs[i]} y={H - 8} textAnchor="middle" fontSize={11} fill="#64748b">{monthLabel(d.month)}</text>
            ))}
            {hover !== null && <line x1={xs[hover]} x2={xs[hover]} y1={PT} y2={PT + ih} stroke="#94a3b8" strokeWidth={1} strokeDasharray="3 3" />}
            {SERIES.map((s) => (
              <g key={s.key}>
                <polyline fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" points={data.map((d, i) => `${xs[i]},${y(d[s.key])}`).join(' ')} />
                {data.length <= 14 && data.map((d, i) => <Marker key={d.month} shape={s.shape} x={xs[i]} y={y(d[s.key])} color={s.color} r={hover === i ? 5.5 : 4} />)}
                {data.length > 14 && hover !== null && <Marker shape={s.shape} x={xs[hover]} y={y(data[hover][s.key])} color={s.color} r={5.5} />}
              </g>
            ))}
            <rect x={PL} y={PT} width={iw} height={ih} fill="transparent" />
          </svg>
          {tip && (
            <div className="pointer-events-none absolute top-2 z-10 min-w-[170px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
              style={{ left: `${tipLeftPct}%`, transform: tipLeftPct > 60 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }} role="status">
              <p className="mb-1 font-semibold text-slate-900">{monthLabel(tip.month)} · {tip.quotes} orçamento{tip.quotes === 1 ? '' : 's'}</p>
              {SERIES.map((s) => (
                <p key={s.key} className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5 text-slate-600"><svg width="10" height="10" aria-hidden><Marker shape={s.shape} x={5} y={5} color={s.color} r={3} /></svg>{s.label}</span>
                  <span className="font-mono font-semibold text-slate-900">{formatCurrency(tip[s.key])}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
