import { createHash } from 'node:crypto';
import { rateLimitPK } from '../database/keys.js';
import { deleteItem, getItem, updateItem } from '../database/ops.js';
import { tooMany } from '../core/errors.js';

const nowSec = () => Math.floor(Date.now() / 1000);

export const hashKey = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 40);

export interface LimitRule {
  /** Nome lógico do contador (ex.: "login:email"). */
  scope: string;
  key: string;
  max: number;
  windowSeconds: number;
}

/** Lança 429 quando o contador da janela já atingiu o máximo (não incrementa). */
export async function assertNotLimited(rule: LimitRule): Promise<void> {
  const item = await getItem({ PK: rateLimitPK(`${rule.scope}:${hashKey(rule.key)}`), SK: 'COUNTER' }, true);
  if (item && item.ttl > nowSec() && item.count >= rule.max) {
    throw tooMany('Muitas tentativas. Aguarde alguns minutos e tente novamente.', item.ttl - nowSec());
  }
}

/** Registra uma tentativa (janela fixa; o atributo `ttl` também expira o item via DynamoDB TTL). */
export async function recordAttempt(rule: LimitRule): Promise<void> {
  const PK = rateLimitPK(`${rule.scope}:${hashKey(rule.key)}`);
  const now = nowSec();
  try {
    // Janela vigente: incrementa.
    await updateItem({
      key: { PK, SK: 'COUNTER' },
      update: 'ADD #c :one',
      condition: 'attribute_exists(PK) AND #ttl > :now',
      names: { '#c': 'count', '#ttl': 'ttl' },
      values: { ':one': 1, ':now': now }
    });
  } catch (err) {
    if ((err as { name?: string }).name !== 'ConditionalCheckFailedException') throw err;
    // Sem janela (ou expirada): abre uma nova.
    await updateItem({
      key: { PK, SK: 'COUNTER' },
      update: 'SET #c = :one, #ttl = :ttl',
      names: { '#c': 'count', '#ttl': 'ttl' },
      values: { ':one': 1, ':ttl': now + rule.windowSeconds }
    });
  }
}

export async function resetAttempts(rule: LimitRule): Promise<void> {
  await deleteItem({ PK: rateLimitPK(`${rule.scope}:${hashKey(rule.key)}`), SK: 'COUNTER' });
}
