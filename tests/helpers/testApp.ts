import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import dynalite from 'dynalite';
import { CreateTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { tableDefinition } from '../../backend/database/tableDefinition.js';
import { resetConfigForTests } from '../../backend/config/env.js';
import { resetDbClientForTests } from '../../backend/database/client.js';
import { CompaniesRepository, SettingsRepository } from '../../backend/repositories/companyRepositories.js';
import { UsersRepository } from '../../backend/repositories/usersRepository.js';
import { apiHandler } from '../../backend/handler.js';
import type { UserRole } from '../../backend/types/index.js';

export interface TestApp {
  baseUrl: string;
  close(): Promise<void>;
  seedCompany(id: string, name?: string): Promise<void>;
  seedUser(companyId: string, role: UserRole, email: string, password?: string, extra?: Record<string, unknown>): Promise<string>;
  client(): ApiClient;
}

export interface ApiClient {
  request<T = any>(method: string, path: string, body?: unknown): Promise<{ status: number; body: T; headers: Headers }>;
  get<T = any>(path: string): Promise<{ status: number; body: T; headers: Headers }>;
  post<T = any>(path: string, body?: unknown): Promise<{ status: number; body: T; headers: Headers }>;
  put<T = any>(path: string, body?: unknown): Promise<{ status: number; body: T; headers: Headers }>;
  patch<T = any>(path: string, body?: unknown): Promise<{ status: number; body: T; headers: Headers }>;
  del<T = any>(path: string): Promise<{ status: number; body: T; headers: Headers }>;
  login(email: string, password: string): Promise<{ status: number; body: any }>;
  cookie(): string;
  /** GET que devolve o corpo como texto (arquivos CSV). */
  getText(path: string): Promise<{ status: number; text: string; bytes: Uint8Array; headers: Headers }>;
}

export async function startTestApp(): Promise<TestApp> {
  const ddbServer = dynalite({ createTableMs: 0, updateTableMs: 0, deleteTableMs: 0 });
  await new Promise<void>((resolve) => ddbServer.listen(0, '127.0.0.1', resolve));
  const ddbPort = (ddbServer.address() as AddressInfo).port;

  process.env.DDB_ENDPOINT = `http://127.0.0.1:${ddbPort}`;
  process.env.DDB_NO_TRANSACTIONS = 'true';
  process.env.DDB_ACCESS_KEY_ID = 'test';
  process.env.DDB_SECRET_ACCESS_KEY = 'test';
  process.env.DDB_REGION = 'us-east-1';
  process.env.DDB_TABLE_NAME = `marmorepro_test_${ddbPort}`;
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-1234567890';
  process.env.NODE_ENV = 'test';
  resetConfigForTests();
  resetDbClientForTests();

  const raw = new DynamoDBClient({ region: 'us-east-1', endpoint: process.env.DDB_ENDPOINT, credentials: { accessKeyId: 'test', secretAccessKey: 'test' } });
  await raw.send(new CreateTableCommand(tableDefinition(process.env.DDB_TABLE_NAME)));

  const api: Server = createServer((req, res) => void apiHandler(req, res));
  await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;

  const makeClient = (): ApiClient => {
    let cookie = '';
    const request: ApiClient['request'] = async (method, path, body) => {
      const res = await fetch(`${baseUrl}/api${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      const setCookie = res.headers.getSetCookie?.() ?? [];
      for (const c of setCookie) {
        const pair = c.split(';')[0];
        cookie = pair.endsWith('=') ? '' : pair;
      }
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : undefined, headers: res.headers };
    };
    return {
      request,
      get: (p) => request('GET', p),
      post: (p, b) => request('POST', p, b),
      put: (p, b) => request('PUT', p, b),
      patch: (p, b) => request('PATCH', p, b),
      del: (p) => request('DELETE', p),
      login: (email, password) => request('POST', '/auth/login', { email, password }),
      cookie: () => cookie,
      getText: async (p) => {
        const res = await fetch(`${baseUrl}/api${p}`, { headers: cookie ? { Cookie: cookie } : {} });
        const bytes = new Uint8Array(await res.arrayBuffer());
        return { status: res.status, text: new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes), bytes, headers: res.headers };
      }
    };
  };

  return {
    baseUrl,
    client: makeClient,
    async seedCompany(id, name = `Empresa ${id}`) {
      const now = new Date().toISOString();
      await CompaniesRepository.put({
        id, name, trade_name: name, document: '12.345.678/0001-90', phone: '(21) 99999-0000', whatsapp: '', email: 'x@x.com',
        address: 'Rua A', number: '1', neighborhood: 'Centro', city: 'Rio', state: 'RJ', zip_code: '20000-000', created_at: now, updated_at: now
      });
      await SettingsRepository.put({
        id: `sett-${id}`, company_id: id, pricing_method: 'MARGIN', default_profit_margin: 35, default_markup: 1.5,
        default_freight_type: 'FIXO', default_freight_value: 0, default_delivery_days: 'Até 10 dias úteis',
        default_validity_days: 15, default_payment_terms: 'Sinal de 50% e restante na entrega', created_at: now, updated_at: now
      });
    },
    async seedUser(companyId, role, email, password = 'Senha1234', extra = {}) {
      const user = await UsersRepository.create(companyId, {
        name: `User ${role}`, email, role, active: true, password_hash: bcrypt.hashSync(password, 4), ...extra
      });
      return user.id;
    },
    async close() {
      await new Promise<void>((r) => api.close(() => r()));
      await new Promise<void>((r) => ddbServer.close(() => r()));
      resetDbClientForTests();
    }
  };
}
