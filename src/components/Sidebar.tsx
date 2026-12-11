import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Boxes, DollarSign, FileText, Scissors, Layers, LayoutDashboard, LogOut, PlusCircle, Settings, ShieldCheck, Sparkles, Truck, UserCog, Users, Wrench, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { logoUrl } from '../assets';

interface Props {
  open: boolean;
  onClose: () => void;
}

const ROLE_LABEL = { ADMIN: 'Administrador', ORCAMENTISTA: 'Orçamentista', VENDEDOR: 'Vendedor' } as const;

export const Sidebar: React.FC<Props> = ({ open, onClose }) => {
  const { user, company, logout, can } = useAuth();
  const navigate = useNavigate();

  const items = [
    { to: '/', label: 'Painel', icon: LayoutDashboard, show: can('dashboard:read'), end: true },
    { to: '/orcamentos', label: 'Orçamentos', icon: FileText, show: can('quotes:read') },
    { to: '/clientes', label: 'Clientes', icon: Users, show: can('customers:read') },
    { to: '/planos-de-corte', label: 'Planos de corte', icon: Scissors, show: can('quotes:read') },
    { to: '/estoque-de-sobras', label: 'Estoque de sobras', icon: Boxes, show: can('quotes:read') },
    { to: '/materiais', label: 'Materiais', icon: Layers, show: can('catalog:read') },
    { to: '/acabamentos', label: 'Acabamentos', icon: Sparkles, show: can('catalog:read') },
    { to: '/servicos', label: 'Serviços', icon: Wrench, show: can('catalog:read') },
    { to: '/financeiro', label: 'Financeiro', icon: DollarSign, show: can('finance:read') },
    { to: '/instalacoes', label: 'Instalações', icon: Truck, show: can('installations:read') },
    { to: '/configuracoes', label: 'Configurações', icon: Settings, show: can('settings:read') },
    { to: '/usuarios', label: 'Usuários', icon: UserCog, show: can('users:manage') },
    { to: '/auditoria', label: 'Auditoria', icon: ShieldCheck, show: can('audit:read') }
  ].filter((i) => i.show);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-stone-900/60 lg:hidden" onClick={onClose} aria-hidden />}
      <aside
        aria-label="Menu principal"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-stone-800 bg-stone-950 text-stone-200 transition-transform duration-300 lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex items-center justify-between border-b border-stone-800 p-5">
          <div className="flex min-w-0 items-center gap-3">
            <img src={company?.logo || logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg border border-stone-700 object-cover" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-white">Marmoraria Cesar Rangel</p>
              <p className="truncate text-[11px] text-stone-400">{company?.trade_name || 'Gestão de marmoraria'}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-md p-2 text-stone-400 hover:bg-stone-800 hover:text-white lg:hidden" aria-label="Fechar menu">
            <X className="h-5 w-5" />
          </button>
        </div>

        {can('quotes:write') && (
          <div className="p-4 pb-2">
            <button onClick={() => { navigate('/orcamentos/novo'); onClose(); }} className="btn-primary w-full">
              <PlusCircle className="h-4 w-4" /> Novo orçamento
            </button>
          </div>
        )}

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${isActive ? 'bg-stone-800 text-white' : 'text-stone-400 hover:bg-stone-900 hover:text-stone-100'}`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-emerald-400' : 'text-stone-500'}`} />
                  <span className="truncate">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-stone-800 p-3">
          <div className="flex items-center justify-between rounded-lg bg-stone-900 p-2.5">
            <div className="min-w-0 pr-2">
              <p className="truncate text-sm font-medium text-white">{user?.name}</p>
              <p className="text-[11px] text-emerald-400">{user ? ROLE_LABEL[user.role] : ''}</p>
            </div>
            <button onClick={handleLogout} title="Sair" aria-label="Sair" className="rounded-md p-2 text-stone-400 hover:bg-stone-800 hover:text-rose-400">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
