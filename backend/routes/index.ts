import type { Route } from '../core/http.js';
import * as auth from '../controllers/authController.js';
import * as b from '../controllers/businessController.js';

const R = (method: Route['method'], path: string, access: Route['access'], permission: Route['permission'] | undefined, handler: Route['handler']): Route => ({ method, path, access, permission, handler });
const pub = (m: Route['method'], p: string, h: Route['handler']) => R(m, p, 'public', undefined, h);
const prot = (m: Route['method'], p: string, perm: Route['permission'], h: Route['handler']) => R(m, p, 'authenticated', perm, h);

/** Tabela de rotas da API. Cada rota declara a permissão exigida – verificada no servidor. */
export const routes: Route[] = [
  // Autenticação
  pub('POST', '/auth/login', auth.loginHandler),
  pub('POST', '/auth/forgot-password', auth.forgotPasswordHandler),
  pub('POST', '/auth/reset-password', auth.resetPasswordHandler),
  pub('POST', '/auth/logout', auth.logoutHandler),
  prot('GET', '/auth/me', undefined, auth.meHandler),
  prot('POST', '/auth/change-password', undefined, auth.changePasswordHandler),

  // Usuários (ADMIN)
  prot('GET', '/users', 'users:manage', auth.listUsers),
  prot('POST', '/users', 'users:manage', auth.createUser),
  prot('PUT', '/users/:id', 'users:manage', auth.updateUser),
  prot('POST', '/users/:id/reset-password', 'users:manage', auth.adminResetPassword),

  prot('GET', '/dashboard', 'dashboard:read', b.dashboard),

  prot('GET', '/customers', 'customers:read', b.listCustomers),
  prot('GET', '/customers/:id', 'customers:read', b.getCustomer),
  prot('POST', '/customers', 'customers:write', b.createCustomer),
  prot('PUT', '/customers/:id', 'customers:write', b.updateCustomer),
  prot('DELETE', '/customers/:id', 'customers:delete', b.deleteCustomer),

  prot('GET', '/materials', 'catalog:read', b.materials.list),
  prot('POST', '/materials', 'catalog:write', b.materials.create),
  prot('PUT', '/materials/:id', 'catalog:write', b.materials.update),
  prot('DELETE', '/materials/:id', 'catalog:delete', b.materials.remove),

  prot('GET', '/finishes', 'catalog:read', b.finishes.list),
  prot('POST', '/finishes', 'catalog:write', b.finishes.create),
  prot('PUT', '/finishes/:id', 'catalog:write', b.finishes.update),
  prot('DELETE', '/finishes/:id', 'catalog:delete', b.finishes.remove),

  prot('GET', '/services', 'catalog:read', b.services.list),
  prot('POST', '/services', 'catalog:write', b.services.create),
  prot('PUT', '/services/:id', 'catalog:write', b.services.update),
  prot('DELETE', '/services/:id', 'catalog:delete', b.services.remove),

  prot('POST', '/quotes/calculate', 'quotes:read', b.calculatePreview),
  prot('GET', '/quotes/export', 'quotes:read', b.exportQuotes), // antes de /quotes/:id
  prot('GET', '/quotes', 'quotes:read', b.listQuotes),
  prot('GET', '/quotes/:id', 'quotes:read', b.getQuote),
  prot('POST', '/quotes', 'quotes:write', b.createQuote),
  prot('PUT', '/quotes/:id', 'quotes:write', b.updateQuote),
  prot('DELETE', '/quotes/:id', 'quotes:delete', b.deleteQuote),
  prot('POST', '/quotes/:id/duplicate', 'quotes:write', b.duplicateQuote),
  prot('PATCH', '/quotes/:id/status', 'quotes:status', b.updateQuoteStatus),

  // Plano de corte e estoque de sobras (usam as permissões de orçamentos)
  prot('GET', '/offcuts', 'quotes:read', b.listOffcuts),
  prot('POST', '/offcuts', 'quotes:write', b.createOffcut),
  prot('POST', '/offcuts/consume', 'quotes:write', b.consumeOffcuts),
  prot('PUT', '/offcuts/:id', 'quotes:write', b.updateOffcut),
  prot('DELETE', '/offcuts/:id', 'quotes:write', b.deleteOffcut),
  prot('GET', '/cutting-plans', 'quotes:read', b.listCuttingPlans),
  prot('GET', '/quotes/:id/cutting-plan', 'quotes:read', b.getCuttingPlan),
  prot('PUT', '/quotes/:id/cutting-plan', 'quotes:write', b.saveCuttingPlan),
  prot('DELETE', '/quotes/:id/cutting-plan', 'quotes:write', b.deleteCuttingPlan),

  prot('GET', '/finance/export', 'finance:read', b.exportFinance),
  prot('GET', '/finance', 'finance:read', b.finance),
  prot('PATCH', '/finance/payments/:id/status', 'payments:write', b.updatePaymentStatus),

  prot('GET', '/installations', 'installations:read', b.listInstallations),
  prot('POST', '/installations', 'installations:write', b.createInstallation),
  prot('PUT', '/installations/:id', 'installations:write', b.updateInstallation),

  prot('GET', '/settings/logo', 'settings:read', b.getLogo),
  prot('PUT', '/settings/logo', 'settings:write', b.setLogo),
  prot('DELETE', '/settings/logo', 'settings:write', b.removeLogo),
  prot('GET', '/settings', 'settings:read', b.getSettings),
  prot('PUT', '/settings', 'settings:write', b.updateSettings),

  prot('GET', '/audit-logs', 'audit:read', b.listAudit)
];
