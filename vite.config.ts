import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Em desenvolvimento a API roda dentro do próprio Vite (mesma origem, sem proxy/CORS),
 * usando exatamente o mesmo handler da função serverless da Vercel (backend/handler.ts).
 */
function localApi(mode: string): Plugin {
  return {
    name: 'marmorepro-local-api',
    apply: 'serve',
    configureServer(server) {
      // Variáveis do .env (sem prefixo VITE_) ficam disponíveis APENAS ao servidor, nunca ao bundle do navegador.
      Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
      server.middlewares.use('/api', async (req, res) => {
        req.url = `/api${req.url}`;
        try {
          const mod = await server.ssrLoadModule('/backend/handler.ts');
          await mod.apiHandler(req, res);
        } catch (err) {
          console.error('[api:dev]', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: (err as Error).message }));
        }
      });
    }
  };
}

export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? './' : '/',
  plugins: [react(), tailwindcss(), localApi(mode)],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 700
  }
}));
