import { compileRoutes, createApiHandler } from './core/http.js';
import { authenticate } from './middleware/auth.js';
import { requirePermission } from './middleware/permissions.js';
import { routes } from './routes/index.js';

/** Handler HTTP único da API (usado pela função serverless da Vercel, pelo servidor de desenvolvimento e pelos testes). */
export const apiHandler = createApiHandler({
  routes: compileRoutes(routes),
  authenticate,
  authorize: (auth, permission) => requirePermission(auth.role, permission)
});
