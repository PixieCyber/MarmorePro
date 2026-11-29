import type { User } from '../types/index.js';
import { companyPK, emailPK, SK, SK_PREFIX, stripInternal } from '../database/keys.js';
import { getItem, Item, newId, nowIso, putItem, queryAll, transactWrite, tx, updateItem } from '../database/ops.js';
import { conflict, notFound } from '../core/errors.js';

const toUser = (item: Item): User => stripInternal(item) as unknown as User;

/**
 * Usuários vivem em C#{empresa}/USER#{id}. A unicidade global do e-mail (necessária
 * para o login, que ainda não conhece a empresa) é garantida por um item de trava
 * EMAIL#{email}/LOCK gravado na mesma transação.
 */
export const UsersRepository = {
  async findById(companyId: string, id: string): Promise<User | undefined> {
    const item = await getItem({ PK: companyPK(companyId), SK: SK.user(id) }, true);
    return item ? toUser(item) : undefined;
  },

  /** Busca global por e-mail (login). */
  async findByEmail(email: string): Promise<User | undefined> {
    const lock = await getItem({ PK: emailPK(email), SK: 'LOCK' }, true);
    if (!lock) return undefined;
    return this.findById(lock.company_id, lock.user_id);
  },

  async listByCompany(companyId: string): Promise<User[]> {
    const items = await queryAll<Item>({ pk: companyPK(companyId), sk: { beginsWith: SK_PREFIX.user } });
    return items.map(toUser);
  },

  async create(companyId: string, data: Omit<User, 'id' | 'company_id' | 'created_at' | 'updated_at'>, id?: string, createdAt?: string): Promise<User> {
    const now = nowIso();
    const user: User = {
      token_version: 0,
      ...data,
      email: data.email.trim().toLowerCase(),
      id: id || newId('usr'),
      company_id: companyId,
      created_at: createdAt || now,
      updated_at: now
    };
    try {
      await transactWrite([
        tx.putNew({ PK: companyPK(companyId), SK: SK.user(user.id), _type: 'USER', ...user }),
        tx.putNew({ PK: emailPK(user.email), SK: 'LOCK', _type: 'EMAIL_LOCK', company_id: companyId, user_id: user.id })
      ]);
    } catch (err) {
      if ((err as { status?: number }).status === 409) throw conflict('Já existe um usuário com este e-mail.');
      throw err;
    }
    return user;
  },

  async update(companyId: string, id: string, patch: Partial<User>): Promise<User> {
    const existing = await this.findById(companyId, id);
    if (!existing) throw notFound('Usuário não encontrado.');
    const merged: User = { ...existing, ...patch, id, company_id: companyId, updated_at: nowIso() };
    if (patch.email) merged.email = patch.email.trim().toLowerCase();

    const ops = [tx.put({ PK: companyPK(companyId), SK: SK.user(id), _type: 'USER', ...merged }, { condition: 'attribute_exists(PK)' })];
    if (merged.email !== existing.email) {
      ops.push(tx.putNew({ PK: emailPK(merged.email), SK: 'LOCK', _type: 'EMAIL_LOCK', company_id: companyId, user_id: id }));
      ops.push(tx.delete({ PK: emailPK(existing.email), SK: 'LOCK' }));
    }
    try {
      await transactWrite(ops);
    } catch (err) {
      if ((err as { status?: number }).status === 409 && merged.email !== existing.email) throw conflict('Já existe um usuário com este e-mail.');
      throw err;
    }
    return merged;
  },

  /** Troca de senha + invalidação de sessões antigas (token_version). */
  async setPassword(companyId: string, id: string, passwordHash: string): Promise<void> {
    await updateItem({
      key: { PK: companyPK(companyId), SK: SK.user(id) },
      update: 'SET password_hash = :h, must_change_password = :f, updated_at = :now ADD token_version :one',
      condition: 'attribute_exists(PK)',
      values: { ':h': passwordHash, ':f': false, ':now': nowIso(), ':one': 1 }
    });
  },

  async touchLogin(companyId: string, id: string): Promise<void> {
    await updateItem({
      key: { PK: companyPK(companyId), SK: SK.user(id) },
      update: 'SET last_login_at = :now',
      values: { ':now': nowIso() }
    });
  },

  async bumpTokenVersion(companyId: string, id: string): Promise<void> {
    await updateItem({
      key: { PK: companyPK(companyId), SK: SK.user(id) },
      update: 'ADD token_version :one',
      values: { ':one': 1 }
    });
  },

  async putRaw(user: User): Promise<void> {
    await putItem({ PK: companyPK(user.company_id), SK: SK.user(user.id), _type: 'USER', ...user });
  }
};
