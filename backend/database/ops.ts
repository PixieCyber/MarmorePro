import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  BatchWriteCommand,
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand
} from '@aws-sdk/lib-dynamodb';
import { ConditionalCheckFailedException, TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { getConfig } from '../config/env.js';
import { badRequest, conflict } from '../core/errors.js';
import { ddb, tableName } from './client.js';

export type Item = Record<string, any>;
export type Key = { PK: string; SK: string };

export function newId(prefix: string): string {
  return `${prefix}-${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function isConditionFailure(err: unknown): boolean {
  return (
    err instanceof ConditionalCheckFailedException ||
    (err instanceof TransactionCanceledException &&
      (err.CancellationReasons || []).some((r) => r.Code === 'ConditionalCheckFailed')) ||
    (err as { name?: string })?.name === 'ConditionalCheckFailedException'
  );
}

export async function getItem(key: Key, consistent = false): Promise<Item | undefined> {
  const res = await ddb().send(new GetCommand({ TableName: tableName(), Key: key, ConsistentRead: consistent }));
  return res.Item as Item | undefined;
}

export async function putItem(item: Item, opts: { ifNotExists?: boolean; condition?: string; values?: Item; names?: Record<string, string> } = {}) {
  await ddb().send(
    new PutCommand({
      TableName: tableName(),
      Item: item,
      ConditionExpression: opts.ifNotExists ? 'attribute_not_exists(PK)' : opts.condition,
      ExpressionAttributeValues: opts.values,
      ExpressionAttributeNames: opts.names
    })
  );
}

export async function deleteItem(key: Key, condition?: string): Promise<void> {
  await ddb().send(new DeleteCommand({ TableName: tableName(), Key: key, ConditionExpression: condition }));
}

export interface UpdateSpec {
  key: Key;
  update: string;
  condition?: string;
  names?: Record<string, string>;
  values?: Item;
}

export async function updateItem(spec: UpdateSpec): Promise<Item | undefined> {
  const res = await ddb().send(
    new UpdateCommand({
      TableName: tableName(),
      Key: spec.key,
      UpdateExpression: spec.update,
      ConditionExpression: spec.condition,
      ExpressionAttributeNames: spec.names,
      ExpressionAttributeValues: spec.values,
      ReturnValues: 'ALL_NEW'
    })
  );
  return res.Attributes as Item | undefined;
}

// ---------------------------------------------------------------------------
// Paginação (cursor assinado com HMAC para impedir adulteração)
// ---------------------------------------------------------------------------

function sign(payload: string): string {
  return createHmac('sha256', getConfig().jwtSecret).update(payload).digest('base64url');
}

export function encodeCursor(key: Record<string, unknown> | undefined): string | null {
  if (!key) return null;
  const payload = Buffer.from(JSON.stringify(key)).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function decodeCursor(cursor: string | undefined | null): Record<string, any> | undefined {
  if (!cursor) return undefined;
  const [payload, sig] = cursor.split('.');
  if (!payload || !sig) throw badRequest('Cursor de paginação inválido.');
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    throw badRequest('Cursor de paginação inválido.');
  }
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    throw badRequest('Cursor de paginação inválido.');
  }
}

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export interface QuerySpec {
  index?: 'GSI1' | 'GSI2' | 'GSI3';
  pk: string;
  /** Condição sobre a sort key. */
  sk?:
    | { beginsWith: string }
    | { between: [string, string] }
    | { lt: string }
    | { lte: string }
    | { gt: string }
    | { gte: string };
  forward?: boolean;
  limit?: number;
  cursor?: string | null;
  filter?: { expression: string; names?: Record<string, string>; values?: Item };
  consistent?: boolean;
}

function buildQuery(spec: QuerySpec, startKey: Record<string, any> | undefined, limit: number | undefined) {
  const pkAttr = spec.index ? `${spec.index}PK` : 'PK';
  const skAttr = spec.index ? `${spec.index}SK` : 'SK';
  const names: Record<string, string> = { '#pk': pkAttr, ...(spec.filter?.names || {}) };
  const values: Item = { ':pk': spec.pk, ...(spec.filter?.values || {}) };
  let cond = '#pk = :pk';

  if (spec.sk) {
    names['#sk'] = skAttr;
    if ('beginsWith' in spec.sk) {
      cond += ' AND begins_with(#sk, :sk)';
      values[':sk'] = spec.sk.beginsWith;
    } else if ('between' in spec.sk) {
      cond += ' AND #sk BETWEEN :sk1 AND :sk2';
      values[':sk1'] = spec.sk.between[0];
      values[':sk2'] = spec.sk.between[1];
    } else if ('lt' in spec.sk) {
      cond += ' AND #sk < :sk';
      values[':sk'] = spec.sk.lt;
    } else if ('lte' in spec.sk) {
      cond += ' AND #sk <= :sk';
      values[':sk'] = spec.sk.lte;
    } else if ('gt' in spec.sk) {
      cond += ' AND #sk > :sk';
      values[':sk'] = spec.sk.gt;
    } else if ('gte' in spec.sk) {
      cond += ' AND #sk >= :sk';
      values[':sk'] = spec.sk.gte;
    }
  }

  return new QueryCommand({
    TableName: tableName(),
    IndexName: spec.index,
    KeyConditionExpression: cond,
    FilterExpression: spec.filter?.expression,
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
    ScanIndexForward: spec.forward ?? true,
    Limit: limit,
    ExclusiveStartKey: startKey,
    ConsistentRead: spec.index ? undefined : spec.consistent
  });
}

/**
 * Consulta paginada que devolve até `limit` itens *após o filtro*.
 * (O `Limit` do DynamoDB é aplicado antes do filtro, então repetimos até preencher a página.)
 */
export async function queryPage<T = Item>(spec: QuerySpec): Promise<Page<T>> {
  const limit = Math.min(Math.max(spec.limit ?? 25, 1), 200);
  let startKey = decodeCursor(spec.cursor);
  const collected: T[] = [];
  let lastKey: Record<string, any> | undefined;
  let guard = 0;

  while (guard++ < 50) {
    const res = await ddb().send(buildQuery(spec, startKey, spec.filter ? undefined : limit - collected.length));
    const batch = (res.Items || []) as T[];
    lastKey = res.LastEvaluatedKey;

    if (collected.length + batch.length >= limit) {
      // Ao cortar a página no meio do lote, o cursor precisa apontar para o último item devolvido.
      const take = limit - collected.length;
      collected.push(...batch.slice(0, take));
      if (take < batch.length) {
        const lastItem = batch[take - 1] as Item;
        lastKey = pickKey(lastItem, spec.index);
      }
      return { items: collected, next_cursor: encodeCursor(lastKey) };
    }
    collected.push(...batch);
    if (!lastKey) return { items: collected, next_cursor: null };
    startKey = lastKey;
  }
  return { items: collected, next_cursor: encodeCursor(lastKey) };
}

function pickKey(item: Item, index?: string): Record<string, any> {
  const key: Record<string, any> = { PK: item.PK, SK: item.SK };
  if (index) {
    key[`${index}PK`] = item[`${index}PK`];
    key[`${index}SK`] = item[`${index}SK`];
  }
  return key;
}

/** Lê todas as páginas (com teto de segurança) – usado em coleções naturalmente pequenas. */
export async function queryAll<T = Item>(spec: QuerySpec, maxItems = 5000): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | null | undefined = spec.cursor;
  do {
    const page: Page<T> = await queryPage<T>({ ...spec, cursor, limit: 200 });
    out.push(...page.items);
    cursor = page.next_cursor;
  } while (cursor && out.length < maxItems);
  return out;
}

// ---------------------------------------------------------------------------
// Transações
// ---------------------------------------------------------------------------

export type TxOp =
  | { type: 'put'; item: Item; condition?: string; names?: Record<string, string>; values?: Item }
  | { type: 'update'; key: Key; update: string; condition?: string; names?: Record<string, string>; values?: Item }
  | { type: 'delete'; key: Key; condition?: string; names?: Record<string, string>; values?: Item }
  | { type: 'check'; key: Key; condition: string; names?: Record<string, string>; values?: Item };

export const tx = {
  put: (item: Item, extra: Partial<Omit<Extract<TxOp, { type: 'put' }>, 'type' | 'item'>> = {}): TxOp => ({ type: 'put', item, ...extra }),
  putNew: (item: Item): TxOp => ({ type: 'put', item, condition: 'attribute_not_exists(PK)' }),
  update: (key: Key, update: string, extra: Partial<Omit<Extract<TxOp, { type: 'update' }>, 'type' | 'key' | 'update'>> = {}): TxOp => ({ type: 'update', key, update, ...extra }),
  delete: (key: Key, extra: Partial<Omit<Extract<TxOp, { type: 'delete' }>, 'type' | 'key'>> = {}): TxOp => ({ type: 'delete', key, ...extra }),
  check: (key: Key, condition: string, extra: Partial<Omit<Extract<TxOp, { type: 'check' }>, 'type' | 'key' | 'condition'>> = {}): TxOp => ({ type: 'check', key, condition, ...extra })
};

/**
 * Escrita atômica (até 100 operações) via TransactWriteItems.
 * Quando `DDB_NO_TRANSACTIONS=true` (apenas emuladores como dynalite, que não implementam
 * transações), as operações são aplicadas em sequência – sem atomicidade. Nunca use em produção.
 */
export async function transactWrite(ops: TxOp[]): Promise<void> {
  if (ops.length === 0) return;
  if (ops.length > 100) throw badRequest('Operação excede o limite de 100 itens por transação.');

  if (getConfig().noTransactions) {
    for (const op of ops) await applyOp(op);
    return;
  }

  try {
    await ddb().send(
      new TransactWriteCommand({
        TransactItems: ops.map((op) => {
          switch (op.type) {
            case 'put':
              return { Put: { TableName: tableName(), Item: op.item, ConditionExpression: op.condition, ExpressionAttributeNames: op.names, ExpressionAttributeValues: op.values } };
            case 'update':
              return { Update: { TableName: tableName(), Key: op.key, UpdateExpression: op.update, ConditionExpression: op.condition, ExpressionAttributeNames: op.names, ExpressionAttributeValues: op.values } };
            case 'delete':
              return { Delete: { TableName: tableName(), Key: op.key, ConditionExpression: op.condition, ExpressionAttributeNames: op.names, ExpressionAttributeValues: op.values } };
            case 'check':
              return { ConditionCheck: { TableName: tableName(), Key: op.key, ConditionExpression: op.condition, ExpressionAttributeNames: op.names, ExpressionAttributeValues: op.values } };
          }
        })
      })
    );
  } catch (err) {
    if (isConditionFailure(err)) throw conflict('Os dados foram alterados por outra operação. Recarregue e tente novamente.');
    throw err;
  }
}

async function applyOp(op: TxOp): Promise<void> {
  try {
    switch (op.type) {
      case 'put':
        await putItem(op.item, { condition: op.condition, names: op.names, values: op.values });
        break;
      case 'update':
        await updateItem({ key: op.key, update: op.update, condition: op.condition, names: op.names, values: op.values });
        break;
      case 'delete':
        await ddb().send(new DeleteCommand({ TableName: tableName(), Key: op.key, ConditionExpression: op.condition, ExpressionAttributeNames: op.names, ExpressionAttributeValues: op.values }));
        break;
      case 'check': {
        const item = await getItem(op.key, true);
        const probe = await ddb().send(
          new QueryCommand({
            TableName: tableName(),
            KeyConditionExpression: 'PK = :pk AND SK = :sk',
            FilterExpression: op.condition,
            ExpressionAttributeNames: op.names,
            ExpressionAttributeValues: { ':pk': op.key.PK, ':sk': op.key.SK, ...(op.values || {}) },
            ConsistentRead: true
          })
        );
        if (!item || (probe.Items || []).length === 0) throw new ConditionalCheckFailedException({ message: 'check failed', $metadata: {} });
        break;
      }
    }
  } catch (err) {
    if (isConditionFailure(err)) throw conflict('Os dados foram alterados por outra operação. Recarregue e tente novamente.');
    throw err;
  }
}

/** Exclusão em lote (25 por requisição, com reprocessamento de itens não processados). */
export async function batchDelete(keys: Key[]): Promise<void> {
  for (let i = 0; i < keys.length; i += 25) {
    let pending: Record<string, any>[] = keys.slice(i, i + 25).map((Key) => ({ DeleteRequest: { Key } }));
    let attempts = 0;
    while (pending.length && attempts++ < 5) {
      const res = await ddb().send(new BatchWriteCommand({ RequestItems: { [tableName()]: pending } }));
      pending = (res.UnprocessedItems?.[tableName()] as Record<string, any>[]) || [];
      if (pending.length) await new Promise((r) => setTimeout(r, 50 * attempts));
    }
    if (pending.length) throw new Error('Falha ao excluir todos os itens (itens não processados).');
  }
}
