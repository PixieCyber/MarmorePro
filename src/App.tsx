import React, { Suspense, useEffect, useState } from 'react';
import { BrowserRouter, MemoryRouter, Navigate, Outlet, Route, Routes, useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UiProvider } from './context/UiContext';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { PrintableQuote } from './components/PrintableQuote';
import { ChangePasswordPage, ForgotPasswordPage, LoginPage, ResetPasswordPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { QuotesListPage } from './pages/QuotesListPage';
import { QuoteEditorPage } from './pages/QuoteEditorPage';
import { CustomersPage } from './pages/CustomersPage';
import { CatalogsPage } from './pages/CatalogsPage';
import { FinancePage } from './pages/FinancePage';
import { InstallationsPage } from './pages/InstallationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { AuditPage } from './pages/AuditPage';
import { UsersPage } from './pages/UsersPage';
import { CuttingPlanPage } from './pages/CuttingPlanPage';
import { CuttingPlansListPage } from './pages/CuttingPlansListPage';
import { OffcutsPage } from './pages/OffcutsPage';
import { PwaBanner } from './components/PwaBanner';
import { api } from './services/api';
import type { Quote } from './types';

const Spinner: React.FC = () => (
  <div className="flex min-h-[40vh] items-center justify-center text-slate-400" role="status" aria-label="Carregando">
    <Loader2 className="h-6 w-6 animate-spin" />
  </div>
);

/** Exige sessão; força a troca de senha quando a senha ainda é a padrão. */
const RequireAuth: React.FC = () => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.must_change_password) return <Navigate to="/trocar-senha" replace />;
  return <Outlet />;
};

/** Exige permissão específica; senão mostra mensagem (o servidor também bloqueia). */
const RequirePermission: React.FC<{ permission: string }> = ({ permission }) => {
  const { can } = useAuth();
  if (!can(permission)) {
    return (
      <div className="card mx-auto mt-10 max-w-md p-8 text-center">
        <h2 className="text-lg font-bold text-slate-900">Acesso restrito</h2>
        <p className="mt-2 text-sm text-slate-500">Seu perfil não tem permissão para acessar esta área.</p>
      </div>
    );
  }
  return <Outlet />;
};

const Layout: React.FC = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setMenuOpen(false), [location.pathname]);
  return (
    <div className="min-h-screen font-sans text-slate-900">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[200] focus:rounded focus:bg-white focus:px-3 focus:py-2">Ir para o conteúdo</a>
      <div className="no-print"><Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} /></div>
      <div className="flex min-h-screen flex-col lg:pl-72">
        <PwaBanner />
        <TopBar onOpenMenu={() => setMenuOpen(true)} />
        <main id="conteudo" className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <Suspense fallback={<Spinner />}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  );
};

// ---- adaptadores entre rotas e as telas

const QuoteLoader: React.FC<{ children: (q: Quote) => React.ReactNode }> = ({ children }) => {
  const { id } = useParams();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setQuote(null);
    api.getQuote(id!).then(setQuote).catch((e) => setError(e.message));
  }, [id]);
  if (error) return <div className="card p-8 text-center text-sm text-rose-700" role="alert">{error}</div>;
  if (!quote) return <Spinner />;
  return <>{children(quote)}</>;
};

const QuoteViewRoute: React.FC = () => {
  const { company } = useAuth();
  const navigate = useNavigate();
  return <QuoteLoader>{(q) => <PrintableQuote quote={q} company={q.company ?? company} onBack={() => navigate('/orcamentos')} />}</QuoteLoader>;
};

const CuttingPlanRoute: React.FC = () => <QuoteLoader>{(q) => <CuttingPlanPage quote={q} />}</QuoteLoader>;

const QuoteEditRoute: React.FC = () => {
  const navigate = useNavigate();
  return (
    <QuoteLoader>
      {(q) => <QuoteEditorPage quoteToEdit={q} onSaveSuccess={(s) => navigate(`/orcamentos/${s.id}`)} onCancel={() => navigate(`/orcamentos/${q.id}`)} />}
    </QuoteLoader>
  );
};

const QuoteNewRoute: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return <QuoteEditorPage initialCustomerId={params.get('cliente') || undefined} onSaveSuccess={(s) => navigate(`/orcamentos/${s.id}`)} onCancel={() => navigate('/orcamentos')} />;
};

const DashboardRoute: React.FC = () => {
  const navigate = useNavigate();
  return <DashboardPage onViewQuote={(q) => navigate(`/orcamentos/${q.id}`)} onCreateQuote={() => navigate('/orcamentos/novo')} />;
};

const QuotesRoute: React.FC = () => {
  const navigate = useNavigate();
  return <QuotesListPage onViewQuote={(q) => navigate(`/orcamentos/${q.id}`)} onEditQuote={(q) => navigate(`/orcamentos/${q.id}/editar`)} onCreateQuote={() => navigate('/orcamentos/novo')} />;
};

const CustomersRoute: React.FC = () => {
  const navigate = useNavigate();
  return <CustomersPage onViewQuote={(q) => navigate(`/orcamentos/${q.id}`)} onCreateQuoteForCustomer={(id) => navigate(`/orcamentos/novo?cliente=${encodeURIComponent(id)}`)} />;
};

const NotFound: React.FC = () => (
  <div className="card mx-auto mt-10 max-w-md p-8 text-center">
    <h2 className="text-lg font-bold">Página não encontrada</h2>
    <p className="mt-2 text-sm text-slate-500">O endereço acessado não existe.</p>
  </div>
);

const PublicOnly: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  return user && !user.must_change_password ? <Navigate to="/" replace /> : children;
};

const ChangePasswordRoute: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;
  return <ChangePasswordPage />;
};

const DEMO = import.meta.env.MODE === 'demo';
// Na demonstração (dentro de um quadro isolado) a navegação fica em memória, sem depender da barra de endereço.
const Router: React.ComponentType<{ children: React.ReactNode }> = DEMO ? MemoryRouter : BrowserRouter;

export default function App() {
  return (
    <Router>
      <UiProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
            <Route path="/esqueci-senha" element={<ForgotPasswordPage />} />
            <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
            <Route path="/trocar-senha" element={<ChangePasswordRoute />} />

            <Route element={<RequireAuth />}>
              <Route element={<Layout />}>
                <Route element={<RequirePermission permission="dashboard:read" />}><Route path="/" element={<DashboardRoute />} /></Route>
                <Route element={<RequirePermission permission="quotes:read" />}>
                  <Route path="/orcamentos" element={<QuotesRoute />} />
                  <Route path="/orcamentos/:id" element={<QuoteViewRoute />} />
                </Route>
                <Route element={<RequirePermission permission="quotes:write" />}>
                  <Route path="/orcamentos/novo" element={<QuoteNewRoute />} />
                  <Route path="/orcamentos/:id/editar" element={<QuoteEditRoute />} />
                  <Route path="/orcamentos/:id/plano-de-corte" element={<CuttingPlanRoute />} />
                  <Route path="/planos-de-corte" element={<CuttingPlansListPage />} />
                  <Route path="/estoque-de-sobras" element={<OffcutsPage />} />
                </Route>
                <Route element={<RequirePermission permission="customers:read" />}><Route path="/clientes" element={<CustomersRoute />} /></Route>
                <Route element={<RequirePermission permission="catalog:read" />}>
                  <Route path="/materiais" element={<CatalogsPage initialTab="materials" key="m" />} />
                  <Route path="/acabamentos" element={<CatalogsPage initialTab="finishes" key="f" />} />
                  <Route path="/servicos" element={<CatalogsPage initialTab="services" key="s" />} />
                </Route>
                <Route element={<RequirePermission permission="finance:read" />}><Route path="/financeiro" element={<FinancePage />} /></Route>
                <Route element={<RequirePermission permission="installations:read" />}><Route path="/instalacoes" element={<InstallationsPage />} /></Route>
                <Route element={<RequirePermission permission="settings:read" />}><Route path="/configuracoes" element={<SettingsPage />} /></Route>
                <Route element={<RequirePermission permission="users:manage" />}><Route path="/usuarios" element={<UsersPage />} /></Route>
                <Route element={<RequirePermission permission="audit:read" />}><Route path="/auditoria" element={<AuditPage />} /></Route>
                <Route path="*" element={<NotFound />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </UiProvider>
      {DEMO && (
        <div className="pointer-events-none fixed bottom-2 right-2 z-[90] rounded-full bg-amber-400/95 px-3 py-1 text-[11px] font-bold text-stone-900 shadow">
          DEMONSTRAÇÃO · dados fictícios, nada é salvo
        </div>
      )}
    </Router>
  );
}
