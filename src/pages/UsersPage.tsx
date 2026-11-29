import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Loader2, Plus, UserCheck, UserX } from 'lucide-react';
import { api, ManagedUser } from '../services/api';
import { UserRole } from '../types';
import { useUi } from '../context/UiContext';
import { useAuth } from '../context/AuthContext';
import { formatDate, errorMessage } from '../utils/formatters';

const ROLES: { value: UserRole; label: string }[] = [
  { value: 'ADMIN', label: 'Administrador' },
  { value: 'ORCAMENTISTA', label: 'Orçamentista' },
  { value: 'VENDEDOR', label: 'Vendedor' }
];

export const UsersPage: React.FC = () => {
  const { toast, confirm } = useUi();
  const { user: me } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<{ name: string; email: string; role: UserRole; password: string } | null>(null);
  const [resetFor, setResetFor] = useState<ManagedUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setUsers(await api.getUsers());
    } catch (e) {
      toast('error', errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    setBusy(true);
    try {
      await fn();
      toast('success', okMsg);
      await load();
      return true;
    } catch (e) {
      toast('error', errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (u: ManagedUser) => {
    const ok = await confirm({
      title: u.active ? `Desativar ${u.name}?` : `Reativar ${u.name}?`,
      message: u.active ? 'O usuário perde o acesso imediatamente e as sessões abertas são encerradas.' : 'O usuário volta a poder entrar no sistema.',
      confirmLabel: u.active ? 'Desativar' : 'Reativar',
      danger: u.active
    });
    if (ok) run(() => api.updateUser(u.id, { active: !u.active }), u.active ? 'Usuário desativado.' : 'Usuário reativado.');
  };

  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Usuários</h2>
          <p className="text-xs text-slate-500">Quem acessa o sistema da sua empresa e com qual perfil.</p>
        </div>
        <button className="btn-primary" onClick={() => setForm({ name: '', email: '', role: 'ORCAMENTISTA', password: '' })}>
          <Plus className="h-4 w-4" /> Novo usuário
        </button>
      </div>

      <div className="card overflow-x-auto">
        {loading ? (
          <p className="p-10 text-center text-sm text-slate-500">Carregando…</p>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
              <tr><th className="px-4 py-3">Nome</th><th className="px-4 py-3">Perfil</th><th className="px-4 py-3">Último acesso</th><th className="px-4 py-3">Situação</th><th className="px-4 py-3 text-right">Ações</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3"><p className="font-medium text-slate-900">{u.name}</p><p className="text-xs text-slate-500">{u.email}</p></td>
                  <td className="px-4 py-3">
                    <select aria-label={`Perfil de ${u.name}`} className="field !w-auto !py-1.5" value={u.role} disabled={u.id === me?.id || busy}
                      onChange={(e) => run(() => api.updateUser(u.id, { role: e.target.value as UserRole }), 'Perfil atualizado.')}>
                      {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{u.last_login_at ? formatDate(u.last_login_at) : '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${u.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>{u.active ? 'Ativo' : 'Inativo'}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Redefinir senha" aria-label={`Redefinir senha de ${u.name}`} onClick={() => { setResetFor(u); setNewPassword(''); }}><KeyRound className="h-4 w-4" /></button>
                      {u.id !== me?.id && (
                        <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title={u.active ? 'Desativar' : 'Reativar'} aria-label={u.active ? `Desativar ${u.name}` : `Reativar ${u.name}`} onClick={() => toggleActive(u)}>
                          {u.active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {form && (
        <Modal title="Novo usuário" onClose={() => setForm(null)}>
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api.createUser(form), 'Usuário criado.')) setForm(null); }}>
            <div><label className="label" htmlFor="u-name">Nome</label><input id="u-name" required className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><label className="label" htmlFor="u-email">E-mail</label><input id="u-email" type="email" required className="field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><label className="label" htmlFor="u-role">Perfil</label>
              <select id="u-role" className="field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></div>
            <div><label className="label" htmlFor="u-pass">Senha inicial</label><input id="u-pass" type="password" required autoComplete="new-password" className="field" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <p className="mt-1 text-xs text-slate-500">Mínimo de 8 caracteres, com letras e números. Informe ao usuário por um canal seguro.</p></div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn-secondary" onClick={() => setForm(null)}>Cancelar</button><button className="btn-primary" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Criar</button></div>
          </form>
        </Modal>
      )}

      {resetFor && (
        <Modal title={`Redefinir senha de ${resetFor.name}`} onClose={() => setResetFor(null)}>
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api.resetUserPassword(resetFor.id, newPassword), 'Senha redefinida. As sessões do usuário foram encerradas.')) setResetFor(null); }}>
            <div><label className="label" htmlFor="r-pass">Nova senha</label><input id="r-pass" type="password" required autoComplete="new-password" className="field" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn-secondary" onClick={() => setResetFor(null)}>Cancelar</button><button className="btn-primary" disabled={busy}>Redefinir</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-[60] flex items-end justify-center bg-stone-900/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
    <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-6 shadow-2xl sm:rounded-2xl">
      <div className="mb-4 flex items-center justify-between"><h3 className="font-semibold text-slate-900">{title}</h3><button onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Fechar">✕</button></div>
      {children}
    </div>
  </div>
);
