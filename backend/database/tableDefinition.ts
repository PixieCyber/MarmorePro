import type { CreateTableCommandInput } from '@aws-sdk/client-dynamodb';

/**
 * Definição única da tabela (single-table design). Usada pelo script `db:create-table`
 * e pelos testes. Capacidade On-Demand (PAY_PER_REQUEST).
 *
 * Índices:
 *  - GSI1: listagens temporais por tipo (orçamentos/pagamentos/instalações por data).
 *  - GSI2: listagens por estado (orçamentos por status, pagamentos por status…).
 *  - GSI3: listagens por pai (orçamentos de um cliente).
 */
export function tableDefinition(tableName: string): CreateTableCommandInput {
  const gsi = (n: number) => ({
    IndexName: `GSI${n}`,
    KeySchema: [
      { AttributeName: `GSI${n}PK`, KeyType: 'HASH' as const },
      { AttributeName: `GSI${n}SK`, KeyType: 'RANGE' as const }
    ],
    Projection: { ProjectionType: 'ALL' as const }
  });

  return {
    TableName: tableName,
    BillingMode: 'PAY_PER_REQUEST',
    AttributeDefinitions: [
      { AttributeName: 'PK', AttributeType: 'S' },
      { AttributeName: 'SK', AttributeType: 'S' },
      { AttributeName: 'GSI1PK', AttributeType: 'S' },
      { AttributeName: 'GSI1SK', AttributeType: 'S' },
      { AttributeName: 'GSI2PK', AttributeType: 'S' },
      { AttributeName: 'GSI2SK', AttributeType: 'S' },
      { AttributeName: 'GSI3PK', AttributeType: 'S' },
      { AttributeName: 'GSI3SK', AttributeType: 'S' }
    ],
    KeySchema: [
      { AttributeName: 'PK', KeyType: 'HASH' },
      { AttributeName: 'SK', KeyType: 'RANGE' }
    ],
    GlobalSecondaryIndexes: [gsi(1), gsi(2), gsi(3)]
  };
}
