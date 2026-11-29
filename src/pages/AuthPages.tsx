import React, { useState } from 'react';
import { errorMessage } from '../utils/formatters';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { logoUrl, marbleUrl } from '../assets';

const Shell: React.FC<{ title: string; subtitle?: string; children: React.ReactNode }> = ({ title, subtitle, children }) => (
  <div className="relative min-h-screen flex items-center justify-center bg-stone-950 p-4">
    <img src={marbleUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-20" />
    <div className="relative w-full max-w-md rounded-2xl bg-white p-6 sm:p-8 shadow-2xl">
      <div className="mb-6 flex items-center gap-3">
        <img src={logoUrl} alt="" className="h-11 w-11 rounded-lg object-cover" />
        <div>
          <p className="text-lg font-bold tracking-tight text-slate-900">Marmoraria Cesar Rangel</p>
          <p className="text-[11px] font-mono tracking-wider text-slate-500">GESTÃO DE MARMORARIA</p>
        </div>
      </div>
      <h1 className="text-xl font-bold text-slate-900">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      <div className="mt-6">{children}</div>
    </div>
  </div>
);

const ErrorBox: React.FC<{ message: string | null }> = ({ message }) =>
  message ? <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{message}</div> : null;

const PasswordField: React.FC<{ id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: string }> = ({ id, label, value, onChange, autoComplete, hint }) => {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input id={id} type={show ? 'text' : 'password'} required value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} className="field pl-9 pr-10" />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
};

const PASSWORD_HINT = 'Mínimo de 8 caracteres, com letras e números.';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const u = await login(email.trim(), password);
      navigate(u.must_change_password ? '/trocar-senha' : '/', { replace: true });
    } catch (err) {
      setError(errorMessage(err) || 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Shell title="Entrar" subtitle="Acesse o sistema com seu e-mail e senha.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <ErrorBox message={error} />
        <div>
          <label htmlFor="email" className="label">E-mail</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input id="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="field pl-9" placeholder="voce@suamarmoraria.com.br" />
          </div>
        </div>
        <PasswordField id="password" label="Senha" value={password} onChange={setPassword} autoComplete="current-password" />
        <button type="submit" disabled={loading || !email || !password} className="btn-primary w-full">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />} Entrar
        </button>
        <div className="text-center">
          <Link to="/esqueci-senha" className="text-sm font-medium text-emerald-700 hover:underline">Esqueci minha senha</Link>
        </div>
      </form>
    </Shell>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Shell title="Recuperar senha" subtitle="Informe seu e-mail para receber o link de redefinição.">
      {sent ? (
        <div className="space-y-4">
          <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm text-emerald-900">
            Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha em instantes. O link vale por tempo limitado e só pode ser usado uma vez.
          </div>
          <Link to="/login" className="btn-secondary w-full"><ArrowLeft className="h-4 w-4" /> Voltar ao login</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <ErrorBox message={error} />
          <div>
            <label htmlFor="fp-email" className="label">E-mail</label>
            <input id="fp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field" autoComplete="email" />
          </div>
          <button type="submit" disabled={loading || !email} className="btn-primary w-full">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />} Enviar link
          </button>
          <Link to="/login" className="block text-center text-sm font-medium text-slate-600 hover:underline">Voltar ao login</Link>
        </form>
      )}
    </Shell>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) return setError('As senhas não conferem.');
    setLoading(true);
    try {
      await api.resetPassword(token, password);
      setDone(true);
      setTimeout(() => navigate('/login', { replace: true }), 2500);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <Shell title="Link inválido">
        <p className="text-sm text-slate-600">O link de redefinição está incompleto. Solicite um novo.</p>
        <Link to="/esqueci-senha" className="btn-primary mt-4 w-full">Solicitar novo link</Link>
      </Shell>
    );
  }
  return (
    <Shell title="Nova senha" subtitle="Escolha uma senha nova para acessar o sistema.">
      {done ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm text-emerald-900">Senha redefinida! Redirecionando para o login…</div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <ErrorBox message={error} />
          <PasswordField id="np" label="Nova senha" value={password} onChange={setPassword} autoComplete="new-password" hint={PASSWORD_HINT} />
          <PasswordField id="np2" label="Confirmar nova senha" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          <button type="submit" disabled={loading} className="btn-primary w-full">{loading && <Loader2 className="h-4 w-4 animate-spin" />} Redefinir senha</button>
        </form>
      )}
    </Shell>
  );
};

/** Tela exibida quando a senha atual é a padrão/temporária (must_change_password). */
export const ChangePasswordPage: React.FC = () => {
  const { user, setUser, refreshCompany, logout } = useAuth();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) return setError('As senhas não conferem.');
    setLoading(true);
    try {
      const res = await api.changePassword(current, password);
      setUser(res.user);
      await refreshCompany();
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Shell title="Troque sua senha" subtitle={user?.must_change_password ? 'Por segurança, defina uma nova senha antes de continuar.' : 'Defina uma nova senha de acesso.'}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <PasswordField id="cp" label="Senha atual" value={current} onChange={setCurrent} autoComplete="current-password" />
        <PasswordField id="np" label="Nova senha" value={password} onChange={setPassword} autoComplete="new-password" hint={PASSWORD_HINT} />
        <PasswordField id="np2" label="Confirmar nova senha" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        <button type="submit" disabled={loading} className="btn-primary w-full">{loading && <Loader2 className="h-4 w-4 animate-spin" />} Salvar nova senha</button>
        <button type="button" onClick={() => logout().then(() => navigate('/login'))} className="block w-full text-center text-sm text-slate-500 hover:underline">Sair</button>
      </form>
    </Shell>
  );
};
