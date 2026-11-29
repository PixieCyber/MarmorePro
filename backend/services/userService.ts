import { badRequest, conflict, notFound } from '../core/errors.js';
import type { AuthContext } from '../middleware/auth.js';
import { AuditLogsRepository } from '../repositories/auditRepository.js';
import { UsersRepository } from '../repositories/usersRepository.js';
import type { User, UserRole } from '../types/index.js';
import { hashPassword, publicUser } from './authService.js';

const listView = (u: User) => ({ ...publicUser(u), active: u.active, last_login_at: u.last_login_at, created_at: u.created_at });

export const UserService = {
  async list(auth: AuthContext) {
    return (await UsersRepository.listByCompany(auth.companyId)).map(listView).sort((a, b) => a.name.localeCompare(b.name));
  },

  async create(auth: AuthContext, input: { name: string; email: string; role: UserRole; password: string }) {
    const user = await UsersRepository.create(auth.companyId, {
      name: input.name,
      email: input.email,
      role: input.role,
      password_hash: await hashPassword(input.password),
      active: true,
      must_change_password: true
    });
    await AuditLogsRepository.log({
      company_id: auth.companyId, user_id: auth.userId, user_name: auth.name,
      action: 'USUARIO_CRIADO', entity: 'users', entity_id: user.id, new_data: { email: user.email, role: user.role }
    });
    return listView(user);
  },

  async update(auth: AuthContext, id: string, patch: { name?: string; role?: UserRole; active?: boolean }) {
    const existing = await UsersRepository.findById(auth.companyId, id);
    if (!existing) throw notFound('Usuário não encontrado.');
    if (id === auth.userId && (patch.active === false || (patch.role && patch.role !== 'ADMIN'))) {
      throw badRequest('Você não pode desativar ou rebaixar a si mesmo.');
    }
    if (existing.role === 'ADMIN' && (patch.active === false || (patch.role && patch.role !== 'ADMIN'))) {
      const admins = (await UsersRepository.listByCompany(auth.companyId)).filter((u) => u.role === 'ADMIN' && u.active);
      if (admins.length <= 1) throw conflict('A empresa precisa manter ao menos um administrador ativo.');
    }
    const updated = await UsersRepository.update(auth.companyId, id, patch);
    // Mudou perfil ou foi desativado → derruba sessões abertas.
    if (patch.active === false || (patch.role && patch.role !== existing.role)) {
      await UsersRepository.bumpTokenVersion(auth.companyId, id);
    }
    await AuditLogsRepository.log({
      company_id: auth.companyId, user_id: auth.userId, user_name: auth.name,
      action: 'USUARIO_ALTERADO', entity: 'users', entity_id: id,
      old_data: { role: existing.role, active: existing.active }, new_data: patch
    });
    return listView(updated);
  },

  async resetPassword(auth: AuthContext, id: string, password: string) {
    const existing = await UsersRepository.findById(auth.companyId, id);
    if (!existing) throw notFound('Usuário não encontrado.');
    await UsersRepository.setPassword(auth.companyId, id, await hashPassword(password));
    await UsersRepository.update(auth.companyId, id, { must_change_password: true });
    await AuditLogsRepository.log({
      company_id: auth.companyId, user_id: auth.userId, user_name: auth.name,
      action: 'SENHA_REDEFINIDA_POR_ADMIN', entity: 'users', entity_id: id
    });
  }
};
