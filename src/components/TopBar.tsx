import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Building2, Menu, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const TITLES: [string, string][] = [
  ['/orcamentos/novo', 'Novo orçamento'],
  ['/orcamentos', 'Orçamentos'],
  ['/clientes', 'Clientes'],
  ['/materiais', 'Materiais'],
  ['/acabamentos', 'Acabamentos'],
  ['/servicos', 'Serviços e recortes'],
  ['/financeiro', 'Financeiro'],
  ['/instalacoes', 'Instalações'],
  ['/configuracoes', 'Configurações'],
  ['/usuarios', 'Usuários'],
  ['/auditoria', 'Auditoria']
];

export const TopBar: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const { company, can } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const title = pathname === '/' ? 'Painel' : TITLES.find(([p]) => pathname.startsWith(p))?.[1] ?? 'Marmoraria Cesar Rangel';

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button onClick={onOpenMenu} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Abrir menu">
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold tracking-tight text-slate-900">{title}</h1>
          {company?.trade_name && <p className="hidden truncate text-[11px] text-slate-500 sm:block">{company.trade_name}</p>}
        </div>
      </div>
      {(company?.city || company?.phone) && (
        <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 md:flex">
          <Building2 className="h-3.5 w-3.5 text-slate-400" />
          {company.city && <span className="font-medium">{company.city}{company.state ? ` - ${company.state}` : ''}</span>}
          {company.phone && <span className="font-mono text-[11px] text-slate-500">{company.phone}</span>}
        </div>
      )}
      {can('quotes:write') && !pathname.startsWith('/orcamentos/novo') && (
        <button onClick={() => navigate('/orcamentos/novo')} className="btn-primary !px-3.5 !py-2">
          <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Criar orçamento</span>
        </button>
      )}
    </header>
  );
};
