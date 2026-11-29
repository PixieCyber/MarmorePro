import { ok, type Handler } from '../core/http.js';
import { unauthorized } from '../core/errors.js';
import { changePassword, login, logoutCookie, me, requestPasswordReset, resetPassword } from '../services/authService.js';
import { UserService } from '../services/userService.js';
import { adminResetPasswordSchema, changePasswordSchema, createUserSchema, forgotPasswordSchema, loginSchema, resetPasswordSchema, updateUserSchema } from '../validators/schemas.js';
import { AuditLogsRepository } from '../repositories/auditRepository.js';

export const loginHandler: Handler = async (ctx) => {
  const { email, password } = loginSchema.parse(ctx.body);
  const result = await login(email, password, ctx.ip);
  return ok({ user: result.user }, 200, { cookies: [result.cookie] });
};

export const logoutHandler: Handler = async (ctx) => {
  if (ctx.auth) {
    await AuditLogsRepository.log({ company_id: ctx.auth.companyId, user_id: ctx.auth.userId, user_name: ctx.auth.name, action: 'LOGOUT', entity: 'users', entity_id: ctx.auth.userId });
  }
  return ok({ message: 'Sessão encerrada.' }, 200, { cookies: [logoutCookie()] });
};

export const meHandler: Handler = async (ctx) => {
  if (!ctx.auth) throw unauthorized();
  return ok({ user: await me(ctx.auth) });
};

export const changePasswordHandler: Handler = async (ctx) => {
  const { current_password, new_password } = changePasswordSchema.parse(ctx.body);
  const result = await changePassword(ctx.auth!, current_password, new_password);
  return ok({ user: result.user }, 200, { cookies: [result.cookie] });
};

export const forgotPasswordHandler: Handler = async (ctx) => {
  const { email } = forgotPasswordSchema.parse(ctx.body);
  await requestPasswordReset(email, ctx.ip);
  return ok({ message: 'Se o e-mail estiver cadastrado, você receberá as instruções em instantes.' });
};

export const resetPasswordHandler: Handler = async (ctx) => {
  const { token, password } = resetPasswordSchema.parse(ctx.body);
  await resetPassword(token, password);
  return ok({ message: 'Senha redefinida com sucesso. Faça login com a nova senha.' });
};

// ---- administração de usuários
export const listUsers: Handler = async (ctx) => ok(await UserService.list(ctx.auth!));
export const createUser: Handler = async (ctx) => ok(await UserService.create(ctx.auth!, createUserSchema.parse(ctx.body)), 201);
export const updateUser: Handler = async (ctx) => ok(await UserService.update(ctx.auth!, ctx.params.id, updateUserSchema.parse(ctx.body)));
export const adminResetPassword: Handler = async (ctx) => {
  await UserService.resetPassword(ctx.auth!, ctx.params.id, adminResetPasswordSchema.parse(ctx.body).password);
  return ok({ message: 'Senha redefinida. O usuário deverá trocá-la no próximo acesso.' });
};
