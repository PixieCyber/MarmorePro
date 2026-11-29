import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { getConfig } from '../config/env.js';
import { badRequest, HttpError, unauthorized } from '../core/errors.js';
import { companyPK, resetPK } from '../database/keys.js';
import { deleteItem, getItem, putItem } from '../database/ops.js';
import { signSession, sessionCookie, clearSessionCookie, type AuthContext } from '../middleware/auth.js';
import { assertNotLimited, recordAttempt, resetAttempts } from '../middleware/rateLimit.js';
import { permissionsFor } from '../middleware/permissions.js';
import { AuditLogsRepository } from '../repositories/auditRepository.js';
import { UsersRepository } from '../repositories/usersRepository.js';
import type { User } from '../types/index.js';
import { getMailer } from './mailer.js';

const BCRYPT_COST = 10;
// Hash válido de uma senha aleatória: usado para igualar o tempo de resposta quando o e-mail não existe.
const DUMMY_HASH = bcrypt.hashSync(randomBytes(12).toString('hex'), BCRYPT_COST);

const LOGIN_MAX_PER_EMAIL = 5;
const LOGIN_MAX_PER_IP = 30;
const LOGIN_WINDOW = 15 * 60;
const RESET_TTL_SECONDS = 60 * 60;

export const hashPassword = (password: string) => bcrypt.hash(password, BCRYPT_COST);
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export function publicUser(u: User) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    company_id: u.company_id,
    must_change_password: Boolean(u.must_change_password),
    permissions: permissionsFor(u.role)
  };
}

export async function login(emailRaw: string, password: string, ip: string) {
  const email = emailRaw.trim().toLowerCase();
  const emailRule = { scope: 'login-email', key: email, max: LOGIN_MAX_PER_EMAIL, windowSeconds: LOGIN_WINDOW };
  const ipRule = { scope: 'login-ip', key: ip, max: LOGIN_MAX_PER_IP, windowSeconds: LOGIN_WINDOW };

  await assertNotLimited(emailRule);
  await assertNotLimited(ipRule);

  const user = await UsersRepository.findByEmail(email);
  // bcrypt sempre executa (mesmo sem usuário) para não revelar quais e-mails existem pelo tempo de resposta.
  const valid = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);

  if (!user || !user.active || !user.password_hash || !valid) {
    await Promise.all([recordAttempt(emailRule), recordAttempt(ipRule)]);
    if (user) {
      await AuditLogsRepository.log({
        company_id: user.company_id,
        user_id: user.id,
        user_name: user.name,
        action: 'LOGIN_FALHOU',
        entity: 'users',
        entity_id: user.id,
        new_data: { ip }
      });
    }
    throw unauthorized('E-mail ou senha inválidos.');
  }

  await resetAttempts(emailRule);
  await UsersRepository.touchLogin(user.company_id, user.id);
  await AuditLogsRepository.log({
    company_id: user.company_id,
    user_id: user.id,
    user_name: user.name,
    action: 'LOGIN',
    entity: 'users',
    entity_id: user.id,
    new_data: { ip }
  });

  const token = await signSession(user);
  return { user: publicUser(user), token, cookie: sessionCookie(token) };
}

export function logoutCookie(): string {
  return clearSessionCookie();
}

export async function me(auth: AuthContext) {
  const user = await UsersRepository.findById(auth.companyId, auth.userId);
  if (!user) throw unauthorized();
  return publicUser(user);
}

export async function changePassword(auth: AuthContext, current: string, next: string) {
  const user = await UsersRepository.findById(auth.companyId, auth.userId);
  if (!user?.password_hash || !(await bcrypt.compare(current, user.password_hash))) {
    throw badRequest('Senha atual incorreta.');
  }
  if (current === next) throw badRequest('A nova senha deve ser diferente da atual.');
  await UsersRepository.setPassword(auth.companyId, auth.userId, await hashPassword(next));
  await AuditLogsRepository.log({
    company_id: auth.companyId, user_id: auth.userId, user_name: auth.name,
    action: 'SENHA_ALTERADA', entity: 'users', entity_id: auth.userId
  });
  // setPassword incrementa token_version → emite novo token para manter esta sessão.
  const fresh = (await UsersRepository.findById(auth.companyId, auth.userId))!;
  const token = await signSession(fresh);
  return { user: publicUser(fresh), cookie: sessionCookie(token), token };
}

/** Resposta sempre idêntica, exista o e-mail ou não (evita enumeração de usuários). */
export async function requestPasswordReset(emailRaw: string, ip: string): Promise<void> {
  const email = emailRaw.trim().toLowerCase();
  const rule = { scope: 'forgot-email', key: email, max: 3, windowSeconds: 60 * 60 };
  const ipRule = { scope: 'forgot-ip', key: ip, max: 20, windowSeconds: 60 * 60 };
  await assertNotLimited(rule);
  await assertNotLimited(ipRule);
  await Promise.all([recordAttempt(rule), recordAttempt(ipRule)]);

  const user = await UsersRepository.findByEmail(email);
  if (!user || !user.active) return;

  const token = randomBytes(32).toString('base64url');
  await putItem({
    PK: resetPK(sha256(token)),
    SK: 'TOKEN',
    _type: 'RESET_TOKEN',
    company_id: user.company_id,
    user_id: user.id,
    ttl: Math.floor(Date.now() / 1000) + RESET_TTL_SECONDS
  });

  const base = getConfig().appUrl || '';
  const link = `${base}/redefinir-senha?token=${token}`;
  try {
    await getMailer().send(
      user.email,
      'Marmoraria Cesar Rangel – redefinição de senha',
      `Olá, ${user.name}.\n\nRecebemos um pedido para redefinir a sua senha. Acesse o link abaixo (válido por 1 hora):\n\n${link}\n\nSe você não fez este pedido, ignore esta mensagem.`
    );
  } catch (err) {
    console.error('[auth] falha ao enviar e-mail de recuperação', err);
  }
  await AuditLogsRepository.log({
    company_id: user.company_id, user_id: user.id, user_name: user.name,
    action: 'RECUPERACAO_SENHA_SOLICITADA', entity: 'users', entity_id: user.id, new_data: { ip }
  });
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const key = { PK: resetPK(sha256(token)), SK: 'TOKEN' };
  const item = await getItem(key, true);
  if (!item || item.ttl < Math.floor(Date.now() / 1000)) throw badRequest('Link inválido ou expirado. Solicite uma nova recuperação.');
  // Uso único: a exclusão condicional garante que dois pedidos simultâneos não reutilizem o token.
  try {
    await deleteItem(key, 'attribute_exists(PK)');
  } catch {
    throw badRequest('Link inválido ou expirado. Solicite uma nova recuperação.');
  }
  const user = await UsersRepository.findById(item.company_id, item.user_id);
  if (!user || !user.active) throw badRequest('Link inválido ou expirado. Solicite uma nova recuperação.');
  await UsersRepository.setPassword(user.company_id, user.id, await hashPassword(newPassword));
  await AuditLogsRepository.log({
    company_id: user.company_id, user_id: user.id, user_name: user.name,
    action: 'SENHA_REDEFINIDA', entity: 'users', entity_id: user.id
  });
}

export { companyPK, HttpError };
