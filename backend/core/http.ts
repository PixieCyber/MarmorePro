import type { IncomingMessage, ServerResponse } from 'node:http';
import { ZodError } from 'zod';
import { getConfig } from '../config/env.js';
import { badRequest, HttpError } from './errors.js';
import type { Permission } from '../middleware/permissions.js';
import type { AuthContext } from '../middleware/auth.js';

export interface Ctx {
  method: string;
  path: string;
  query: Record<string, string>;
  params: Record<string, string>;
  body: unknown;
  headers: IncomingMessage['headers'];
  ip: string;
  auth?: AuthContext;
}

export interface Result {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  cookies?: string[];
  /** Resposta que não é JSON (ex.: arquivo CSV para download). */
  raw?: { contentType: string; data: string | Buffer; filename?: string; cacheControl?: string };
  /** Redireciona (302) para a URL informada. */
  redirect?: string;
}

export type Handler = (ctx: Ctx) => Promise<Result | void>;

export interface Route {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  /** `public` dispensa sessão. Caso contrário exige usuário autenticado e, se informado, a permissão. */
  access: 'public' | 'authenticated';
  permission?: Permission;
  handler: Handler;
}

interface Compiled {
  route: Route;
  regex: RegExp;
  keys: string[];
}

export function compileRoutes(routes: Route[]): Compiled[] {
  return routes.map((route) => {
    const keys: string[] = [];
    const pattern = route.path.replace(/:([A-Za-z_]+)/g, (_m, k) => {
      keys.push(k);
      return '([^/]+)';
    });
    return { route, regex: new RegExp(`^${pattern}/?$`), keys };
  });
}

export const ok = (body: unknown, status = 200, extra: Partial<Result> = {}): Result => ({ status, body, ...extra });

const MAX_BODY_BYTES = 1_500_000; // comporta logotipo em data-URL (≤250 KB) com folga

async function readBody(req: IncomingMessage & { body?: unknown }): Promise<unknown> {
  // Em produção (Vercel) o corpo JSON já chega interpretado em req.body.
  if (req.body !== undefined && req.body !== null && req.body !== '') {
    if (typeof req.body === 'string') {
      try { return JSON.parse(req.body); } catch { throw badRequest('Corpo da requisição não é um JSON válido.'); }
    }
    return req.body;
  }
  if (req.method === 'GET' || req.method === 'DELETE' || req.method === 'HEAD') return undefined;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Requisição grande demais.');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw badRequest('Corpo da requisição não é um JSON válido.');
  }
}

function clientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
  return first || req.socket?.remoteAddress || 'unknown';
}

/** Defesa em profundidade contra CSRF (além de SameSite=Strict): valida Origin em métodos que alteram estado. */
function assertSameOrigin(req: IncomingMessage): void {
  const method = req.method || 'GET';
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return;
  const origin = req.headers.origin;
  if (!origin) return; // clientes não-navegador (scripts/testes) não enviam Origin
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, 'Origem inválida.');
  }
  if (originHost !== host && !getConfig().allowedOrigins.includes(origin)) {
    throw new HttpError(403, 'Origem não permitida.');
  }
}

function formatZod(err: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  const first = err.issues[0];
  const where = first?.path.length ? ` (${first.path.join('.')})` : '';
  return { error: `${first?.message ?? 'Dados inválidos.'}${where}`, fields };
}

export interface ApiOptions {
  routes: Compiled[];
  authenticate: (ctx: Ctx) => Promise<AuthContext | undefined>;
  authorize: (auth: AuthContext, permission: Permission) => void;
}

export function createApiHandler(opts: ApiOptions) {
  return async function handle(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
    const send = (status: number, body: unknown, headers: Record<string, string> = {}, cookies: string[] = [], raw?: Result['raw']) => {
      res.statusCode = status;
      if (raw?.cacheControl) headers = { ...headers, 'Cache-Control': raw.cacheControl };
      res.setHeader('Content-Type', raw ? raw.contentType : 'application/json; charset=utf-8');
      if (raw?.filename) res.setHeader('Content-Disposition', `attachment; filename="${raw.filename.replace(/[^\w.-]/g, '_')}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
      if (cookies.length) res.setHeader('Set-Cookie', cookies);
      res.end(raw ? raw.data : body === undefined ? '' : JSON.stringify(body));
    };

    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const path = url.pathname.replace(/^\/api/, '') || '/';
      const method = (req.method || 'GET').toUpperCase();

      if (method === 'OPTIONS') return send(204, undefined);

      let matched: { route: Route; params: Record<string, string> } | undefined;
      let pathExists = false;
      for (const c of opts.routes) {
        const m = c.regex.exec(path);
        if (!m) continue;
        pathExists = true;
        if (c.route.method !== method) continue;
        const params: Record<string, string> = {};
        c.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
        matched = { route: c.route, params };
        break;
      }
      if (!matched) return send(pathExists ? 405 : 404, { error: pathExists ? 'Método não permitido.' : 'Rota não encontrada.' });

      assertSameOrigin(req);

      const ctx: Ctx = {
        method,
        path,
        query: Object.fromEntries(url.searchParams.entries()),
        params: matched.params,
        body: await readBody(req),
        headers: req.headers,
        ip: clientIp(req)
      };

      if (matched.route.access === 'authenticated') {
        ctx.auth = await opts.authenticate(ctx);
        if (!ctx.auth) throw new HttpError(401, 'Sessão expirada ou inválida. Faça login novamente.');
        if (matched.route.permission) opts.authorize(ctx.auth, matched.route.permission);
      }

      const result = (await matched.route.handler(ctx)) || { status: 204 };
      if (result.redirect) return send(302, undefined, { ...result.headers, Location: result.redirect }, result.cookies);
      send(result.status ?? 200, result.body, result.headers, result.cookies, result.raw);
    } catch (err) {
      if (err instanceof HttpError) {
        const headers: Record<string, string> = {};
        const details = err.details as { retryAfterSeconds?: number } | undefined;
        if (err.status === 429 && details?.retryAfterSeconds) headers['Retry-After'] = String(details.retryAfterSeconds);
        return send(err.status, { error: err.message, ...(err.status === 400 && err.details ? { details: err.details } : {}) }, headers);
      }
      if (err instanceof ZodError) return send(400, formatZod(err));
      console.error('[api] erro não tratado', err);
      send(500, { error: 'Erro interno do servidor. Tente novamente em instantes.' });
    }
  };
}
