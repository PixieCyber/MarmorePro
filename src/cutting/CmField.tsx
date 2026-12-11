import React, { useState } from 'react';

interface CmFieldProps {
  label?: string;
  /** Valor em milímetros (o formato interno). A caixa mostra em centímetros. */
  valueMm: number;
  onChangeMm: (mm: number) => void;
  className?: string;
}

/** Campo numérico em cm que guarda o texto digitado, para aceitar "12," sem perder a vírgula. */
export const CmField: React.FC<CmFieldProps> = ({ label, valueMm, onChangeMm, className = '' }) => {
  const [texto, setTexto] = useState<string | null>(null);
  const mostrado = texto ?? String(valueMm / 10).replace('.', ',');
  return (
    <label className={className}>
      {label && <span className="label">{label}</span>}
      <input
        className="field"
        inputMode="decimal"
        value={mostrado}
        onFocus={() => setTexto(mostrado)}
        onChange={(e) => {
          setTexto(e.target.value);
          const n = Number(e.target.value.replace(',', '.'));
          if (Number.isFinite(n) && n >= 0) onChangeMm(Math.round(n * 10));
        }}
        onBlur={() => setTexto(null)}
      />
    </label>
  );
};
