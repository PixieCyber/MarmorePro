import React from 'react';
import { Download, WifiOff } from 'lucide-react';
import { usePwa } from '../pwa/usePwa';

/** Faixa no topo: avisa quando está sem internet e oferece instalar o MarmorePro como aplicativo. */
export const PwaBanner: React.FC = () => {
  const { online, podeInstalar, instalar } = usePwa();
  if (online && !podeInstalar) return null;
  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100 px-4 py-2 text-xs text-slate-700 lg:px-8" role="status">
      {!online ? (
        <span className="flex items-center gap-2">
          <WifiOff className="h-4 w-4" /> Sem internet. A tela continua aberta, mas os dados só carregam e salvam quando a conexão voltar.
        </span>
      ) : (
        <span>Instale o MarmorePro como aplicativo: abre mais rápido, em janela própria.</span>
      )}
      {podeInstalar && (
        <button className="btn-secondary !px-3 !py-1.5 text-xs" onClick={instalar}>
          <Download className="h-3.5 w-3.5" /> Instalar aplicativo
        </button>
      )}
    </div>
  );
};
