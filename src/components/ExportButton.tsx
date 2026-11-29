import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { useUi } from '../context/UiContext';
import { errorMessage } from '../utils/formatters';

/** Botão "Exportar CSV": abre direto no Excel/Google Planilhas (UTF-8, separador ";"). */
export const ExportButton: React.FC<{ onExport: () => Promise<void>; label?: string }> = ({ onExport, label = 'Exportar CSV' }) => {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onExport();
        } catch (err) {
          toast('error', errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
      className="btn-secondary !px-3.5 !py-2 text-xs"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {label}
    </button>
  );
};
