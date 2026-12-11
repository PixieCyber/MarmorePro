import React, { useRef, useState } from 'react';
import { pieceKey, snapPosition } from './manual';
import type { Placed, PlanSheet, SheetSize } from './types';
import { corDaPeca } from './colors';
import { cm } from './units';

interface PlanSvgProps {
  sheet: SheetSize;
  plan: PlanSheet;
  /** Mostra a medida (cm) acima e à esquerda de cada peça, e nas sobras tracejadas. */
  cotas?: boolean;
  /** Quando true, as peças podem ser arrastadas. */
  editable?: boolean;
  kerf?: number;
  trim?: number;
  selected?: string | null;
  /** Chaves (id#n) das peças fora da chapa ou sobrepostas. */
  conflicts?: Set<string>;
  onSelect?: (key: string | null) => void;
  onMove?: (key: string, x: number, y: number) => void;
}

interface Drag {
  key: string;
  startX: number;
  startY: number;
  pieceX: number;
  pieceY: number;
}

/** Linhas de cota: largura em cima da peça e altura ao lado esquerdo, com a medida em cm. */
const Cotas: React.FC<{ x: number; y: number; w: number; h: number; fonte: number }> = ({ x, y, w, h, fonte }) => {
  const f = fonte * 0.75;
  const traco = f / 10;
  return (
    <g pointerEvents="none" stroke="#475569" strokeWidth={traco} fill="#475569" fontSize={f}>
      {w > f * 5 && (
        <>
          <line x1={x} y1={y + f * 0.9} x2={x + w} y2={y + f * 0.9} />
          <line x1={x} y1={y + f * 0.4} x2={x} y2={y + f * 1.4} />
          <line x1={x + w} y1={y + f * 0.4} x2={x + w} y2={y + f * 1.4} />
          <text x={x + w / 2} y={y + f * 2.1} textAnchor="middle" stroke="none">{cm(w)}</text>
        </>
      )}
      {h > f * 5 && (
        <>
          <line x1={x + f * 0.9} y1={y} x2={x + f * 0.9} y2={y + h} />
          <line x1={x + f * 0.4} y1={y} x2={x + f * 1.4} y2={y} />
          <line x1={x + f * 0.4} y1={y + h} x2={x + f * 1.4} y2={y + h} />
          <text x={x + f * 2.1} y={y + h / 2} textAnchor="middle" stroke="none" transform={`rotate(-90 ${x + f * 2.1} ${y + h / 2})`}>{cm(h)}</text>
        </>
      )}
    </g>
  );
};

/** Desenha uma chapa: as peças coloridas e as sobras tracejadas. Escala = milímetros da chapa. */
export const PlanSvg: React.FC<PlanSvgProps> = ({ sheet, plan, cotas = false, editable = false, kerf = 0, trim = 0, selected = null, conflicts, onSelect, onMove }) => {
  const fonte = Math.max(sheet.width, sheet.height) / 55;
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  /** Converte a posição do ponteiro (pixels) para milímetros da chapa. */
  const toMm = (e: React.PointerEvent): { x: number; y: number } => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const r = pt.matrixTransform(ctm.inverse());
    return { x: r.x, y: r.y };
  };

  const iniciar = (e: React.PointerEvent, p: Placed) => {
    if (!editable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = toMm(e);
    const key = pieceKey(p);
    onSelect?.(key);
    setDrag({ key, startX: at.x, startY: at.y, pieceX: p.x, pieceY: p.y });
  };

  const mover = (e: React.PointerEvent, p: Placed) => {
    if (!drag || drag.key !== pieceKey(p)) return;
    const at = toMm(e);
    const alvo = snapPosition(plan, p, drag.pieceX + at.x - drag.startX, drag.pieceY + at.y - drag.startY, kerf, trim, fonte);
    if (alvo.x !== p.x || alvo.y !== p.y) onMove?.(drag.key, Math.max(0, alvo.x), Math.max(0, alvo.y));
  };

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${sheet.width} ${sheet.height}`}
      className={`w-full rounded-lg border border-slate-300 bg-slate-50 ${editable ? 'touch-none' : ''}`}
      role="img"
      aria-label={`Chapa ${plan.index}`}
    >
      {trim > 0 && <rect x={trim} y={trim} width={sheet.width - 2 * trim} height={sheet.height - 2 * trim} fill="none" stroke="#cbd5e1" strokeWidth={fonte / 10} />}
      {plan.offcuts.map((o, i) => (
        <g key={`o${i}`}>
          <rect x={o.x} y={o.y} width={o.w} height={o.h} fill="none" stroke="#94a3b8" strokeDasharray={fonte} strokeWidth={fonte / 8} />
          {cotas && o.w > fonte * 6 && o.h > fonte * 3 && (
            <text x={o.x + o.w / 2} y={o.y + o.h / 2} fontSize={fonte * 0.8} textAnchor="middle" dominantBaseline="middle" fill="#64748b">
              {`${cm(o.w)} × ${cm(o.h)}`}
            </text>
          )}
        </g>
      ))}
      {plan.grain !== 'none' && (
        <text x={sheet.width - fonte * 0.5} y={sheet.height - fonte * 0.5} fontSize={fonte * 0.9} textAnchor="end" fill="#64748b">
          {plan.grain === 'vertical' ? 'veio ↕' : 'veio ↔'}
        </text>
      )}
      {plan.placed.map((p, i) => {
        const key = pieceKey(p);
        const ruim = conflicts?.has(key);
        const sel = selected === key;
        return (
          <g
            key={key}
            className={editable ? 'cursor-grab' : undefined}
            onPointerDown={(e) => iniciar(e, p)}
            onPointerMove={(e) => mover(e, p)}
            onPointerUp={() => setDrag(null)}
            onPointerCancel={() => setDrag(null)}
          >
            <rect
              x={p.x}
              y={p.y}
              width={p.w}
              height={p.h}
              fill={ruim ? '#fecaca' : corDaPeca(p.pid)}
              stroke={ruim ? '#dc2626' : sel ? '#7c3aed' : '#334155'}
              strokeWidth={ruim || sel ? fonte / 4 : fonte / 8}
            />
            {cotas && <Cotas x={p.x} y={p.y} w={p.w} h={p.h} fonte={fonte} />}
            {p.w > fonte * 4 && p.h > fonte * 2.5 && (
              <text x={p.x + p.w / 2} y={p.y + p.h / 2} fontSize={fonte} textAnchor="middle" dominantBaseline="middle" fill="#0f172a" pointerEvents="none">
                <tspan x={p.x + p.w / 2} dy={-fonte * 0.6}>{`${i + 1}. ${p.label}`.slice(0, 20)}</tspan>
                <tspan x={p.x + p.w / 2} dy={fonte * 1.3}>{`${cm(p.w)} × ${cm(p.h)}`}</tspan>
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};
