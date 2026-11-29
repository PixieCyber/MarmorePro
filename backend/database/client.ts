import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { getConfig } from '../config/env.js';

let doc: DynamoDBDocumentClient | null = null;

/** Cliente DynamoDB (somente servidor). Reutilizado entre invocações "quentes" da função serverless. */
export function ddb(): DynamoDBDocumentClient {
  if (doc) return doc;
  const cfg = getConfig();
  const base = new DynamoDBClient({
    region: cfg.region,
    endpoint: cfg.dynamoEndpoint,
    credentials: cfg.credentials,
    maxAttempts: 3
  });
  doc = DynamoDBDocumentClient.from(base, {
    marshallOptions: { removeUndefinedValues: true, convertEmptyValues: false },
    unmarshallOptions: { wrapNumbers: false }
  });
  return doc;
}

export function tableName(): string {
  return getConfig().tableName;
}

export function resetDbClientForTests(): void {
  doc?.destroy();
  doc = null;
}
