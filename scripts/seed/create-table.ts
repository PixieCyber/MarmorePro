/**
 * Cria a tabela DynamoDB do MarmorePro (On-Demand + 3 GSIs). Idempotente: se já existir, não faz nada.
 * ATENÇÃO: em uma conta AWS real isto cria um recurso (cobrança por uso, ~US$0 em baixo volume).
 * Só execute com DDB_* apontando para o ambiente desejado e após autorização.
 *
 * Uso: npm run db:create-table
 */
import { CreateTableCommand, DescribeTableCommand, DynamoDBClient, UpdateTimeToLiveCommand } from '@aws-sdk/client-dynamodb';
import { getConfig } from '../../backend/config/env.js';
import { tableDefinition } from '../../backend/database/tableDefinition.js';

async function main() {
  const cfg = getConfig();
  const client = new DynamoDBClient({ region: cfg.region, endpoint: cfg.dynamoEndpoint, credentials: cfg.credentials });

  try {
    await client.send(new DescribeTableCommand({ TableName: cfg.tableName }));
    console.log(`✔ Tabela "${cfg.tableName}" já existe em ${cfg.region}. Nada a fazer.`);
    return;
  } catch (err) {
    if ((err as { name?: string }).name !== 'ResourceNotFoundException') throw err;
  }

  console.log(`Criando tabela "${cfg.tableName}" em ${cfg.region}${cfg.dynamoEndpoint ? ` (${cfg.dynamoEndpoint})` : ''}…`);
  await client.send(new CreateTableCommand(tableDefinition(cfg.tableName)));

  for (let i = 0; i < 30; i++) {
    const { Table } = await client.send(new DescribeTableCommand({ TableName: cfg.tableName }));
    if (Table?.TableStatus === 'ACTIVE') break;
    await new Promise((r) => setTimeout(r, 2000));
  }

  try {
    await client.send(new UpdateTimeToLiveCommand({ TableName: cfg.tableName, TimeToLiveSpecification: { AttributeName: 'ttl', Enabled: true } }));
    console.log('✔ TTL habilitado no atributo "ttl" (expira tokens de recuperação e contadores de rate limit).');
  } catch (err) {
    console.warn('⚠ Não foi possível habilitar o TTL automaticamente (emuladores não suportam). Habilite manualmente no console AWS.', (err as Error).message);
  }
  console.log('✔ Tabela criada. Recomenda-se ativar o Point-in-Time Recovery no console (ver README).');
}

main().catch((err) => {
  console.error('Falha ao criar a tabela:', err);
  process.exit(1);
});
