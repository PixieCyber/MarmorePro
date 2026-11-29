import { jwtVerify, SignJWT } from 'jose';
import { getConfig } from '../config/env.js';
import type { Ctx } from '../core/http.js';
import { UsersRepository } from '../repositories/usersRepository.js';
import type { User, UserRole } from '../types/index.js';

export interface AuthContext {
  userId: string;
  companyId: string;
  name: string;
  email: string;
  role: UserRole;
}

const ISSUER = 'marmorepro';

function secretKey(): Uint8Array {
  return new TextEncoder().encode(getConfig().jwtSecret);
}

export async function signSession(user: User): Promise<string> {
  const { sessionHours } = getConfig();
  return new SignJWT({ cid: user.company_id, tv: user.token_version ?? 0 })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${sessionHours}h`)
    .sign(secretKey());
}

export function sessionCookie(token: string): string {
  const cfg = getConfig();
  const parts = [`${cfg.cookieName}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${cfg.sessionHours * 3600}`];
  if (cfg.isProduction) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie(): string {
  const cfg = getConfig();
  const parts = [`${cfg.cookieName}=`, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=0'];
  if (cfg.isProduction) parts.push('Secure');
  return parts.join('; ');
}

function readToken(ctx: Ctx): string | undefined {
  const header = ctx.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  const raw = ctx.headers.cookie;
  if (!raw) return undefined;
  const name = getConfig().cookieName;
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return undefined;
}

/**
 * Valida o token E recarrega o usuário no banco a cada requisição:
 * perfil, empresa, status ativo e versão do token vêm sempre do servidor,
 * nunca do que o cliente enviou. Desativar um usuário ou trocar a senha
 * encerra suas sessões imediatamente.
 */
export async function authenticate(ctx: Ctx): Promise<AuthContext | undefined> {
  const token = readToken(ctx);
  if (!token) return undefined;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { issuer: ISSUER, algorithms: ['HS256'] });
    const userId = payload.sub;
    const companyId = payload.cid as string | undefined;
    if (!userId || !companyId) return undefined;
    const user = await UsersRepository.findById(companyId, userId);
    if (!user || !user.active) return undefined;
    if ((user.token_version ?? 0) !== ((payload.tv as number | undefined) ?? 0)) return undefined;
    return { userId: user.id, companyId: user.company_id, name: user.name, email: user.email, role: user.role };
  } catch {
    return undefined;
  }
}
