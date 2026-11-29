import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import type { Company, User } from '../types';

interface AuthState {
  user: User | null;
  company: Company | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (u: User | null) => void;
  refreshCompany: () => Promise<void>;
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export const useAuth = (): AuthState => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de <AuthProvider>');
  return ctx;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCompany = useCallback(async () => {
    try {
      const res = await api.getCompanySettings();
      setCompany(res.company);
    } catch {
      /* a empresa é só decorativa no cabeçalho */
    }
  }, []);

  // Restaura a sessão pelo cookie. Sem sessão válida, o usuário vê a tela de login.
  useEffect(() => {
    api.getCurrentUser()
      .then((u) => { setUser(u); return u.must_change_password ? undefined : refreshCompany(); })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [refreshCompany]);

  // Sessão expirada em qualquer chamada → volta ao login.
  useEffect(() => {
    const onExpired = () => { setUser(null); setCompany(null); };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user: u } = await api.login(email, password);
    setUser(u);
    if (!u.must_change_password) await refreshCompany();
    return u;
  }, [refreshCompany]);

  const logout = useCallback(async () => {
    try { await api.logout(); } catch { /* o cookie expira de qualquer forma */ }
    setUser(null);
    setCompany(null);
  }, []);

  const can = useCallback((p: string) => !!user?.permissions?.includes(p), [user]);

  return (
    <AuthContext.Provider value={{ user, company, loading, login, logout, setUser, refreshCompany, can }}>
      {children}
    </AuthContext.Provider>
  );
};
