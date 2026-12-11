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

/** Gera /precache.json com todos os arquivos de /assets, para o service worker guardar tudo (inclusive o que carrega sob demanda). */
function precacheList(): Plugin {
  return {
    name: 'marmorepro-precache-list',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((f) => f.startsWith('assets/') && /\.(js|css|woff2?|svg|png)$/.test(f))
        .map((f) => `/${f}`);
      this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(files) });
    }
  };
}

export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? './' : '/',
  plugins: [react(), tailwindcss(), localApi(mode), ...(mode === 'demo' ? [] : [precacheList()])],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 700
  }
}));
