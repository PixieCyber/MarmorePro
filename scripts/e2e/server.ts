/**
 * Servidor de testes de tela (E2E): DynamoDB emulado (dynalite) + app em modo dev, tudo local e descartável.
 * Usado pelo Playwright (playwright.config.ts). Nunca fala com a AWS.
 */
import bcrypt from 'bcryptjs';
import dynalite from 'dynalite';
import { createServer } from 'vite';
import { CreateTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';

const DDB_PORT = 8766;
const APP_PORT = 5199;

await new Promise<void>((resolve) => dynalite({ createTableMs: 0 }).listen(DDB_PORT, '127.0.0.1', resolve));

Object.assign(process.env, {
  DDB_ENDPOINT: `http://127.0.0.1:${DDB_PORT}`,
  DDB_NO_TRANSACTIONS: 'true', // dynalite não implementa transações
  DDB_ACCESS_KEY_ID: 'e2e',
  DDB_SECRET_ACCESS_KEY: 'e2e',
  DDB_REGION: 'us-east-1',
  DDB_TABLE_NAME: 'marmorepro_e2e',
  JWT_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e-secret',
  NODE_ENV: 'test'
});

const { tableDefinition } = await import('../../backend/database/tableDefinition.js');
const { CompaniesRepository, SettingsRepository } = await import('../../backend/repositories/companyRepositories.js');
const { UsersRepository } = await import('../../backend/repositories/usersRepository.js');

await new DynamoDBClient({ region: 'us-east-1', endpoint: process.env.DDB_ENDPOINT, credentials: { accessKeyId: 'e2e', secretAccessKey: 'e2e' } })
  .send(new CreateTableCommand(tableDefinition('marmorepro_e2e')));

const now = new Date().toISOString();
await CompaniesRepository.put({
  id: 'e2e', name: 'Marmoraria E2E', trade_name: 'Marmoraria E2E', document: '', phone: '', whatsapp: '', email: 'dono@e2e.test',
  address: '', number: '', neighborhood: '', city: '', state: '', zip_code: '', created_at: now, updated_at: now
});
await SettingsRepository.put({
  id: 'sett-e2e', company_id: 'e2e', pricing_method: 'MARGIN', default_profit_margin: 35, default_markup: 1.5, default_freight_type: 'FIXO',
  default_freight_value: 0, default_delivery_days: 'Até 10 dias úteis', default_validity_days: 15,
  default_payment_terms: 'Sinal de 50% e restante na entrega', created_at: now, updated_at: now
});
await UsersRepository.create('e2e', { name: 'Dono E2E', email: 'dono@e2e.test', role: 'ADMIN', active: true, password_hash: bcrypt.hashSync('Senha1234x', 4) });

const vite = await createServer({ server: { port: APP_PORT, host: '127.0.0.1', strictPort: true }, logLevel: 'warn' });
await vite.listen();
console.info(`E2E pronto em http://127.0.0.1:${APP_PORT}`);
