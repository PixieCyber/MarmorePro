import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { setLogoStorageForTests, type LogoStorage } from '../backend/services/logoStorage.js';
import { startTestApp, type ApiClient, type TestApp } from './helpers/testApp.js';

// PNG 1x1 válido
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

let app: TestApp;
let admin: ApiClient;
let other: ApiClient;
const bucket = new Map<string, { data: Buffer; contentType: string }>();
const memory: LogoStorage = {
  put: async (k, data, contentType) => { bucket.set(k, { data, contentType }); },
  get: async (k) => bucket.get(k),
  remove: async (k) => { bucket.delete(k); }
};

beforeAll(async () => {
  app = await startTestApp();
  await app.seedCompany('co1');
  await app.seedCompany('co2');
  await app.seedUser('co1', 'ADMIN', 'a@a.com');
  await app.seedUser('co1', 'VENDEDOR', 'v@a.com');
  await app.seedUser('co2', 'ADMIN', 'b@b.com');
  admin = app.client();
  await admin.login('a@a.com', 'Senha1234');
  other = app.client();
  await other.login('b@b.com', 'Senha1234');
});
afterAll(() => app.close());
afterEach(() => setLogoStorageForTests(undefined));

describe('logotipo – inline (sem S3)', () => {
  it('salva, serve os bytes e remove', async () => {
    const r = await admin.put('/settings/logo', { data_url: PNG });
    expect(r.status).toBe(200);
    expect(r.body.company.logo).toBe(PNG);
    const img = await admin.getText('/settings/logo');
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type')).toBe('image/png');
    expect([...img.bytes.slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
    expect((await admin.del('/settings/logo')).body.company.logo).toBe('');
    expect((await admin.getText('/settings/logo')).status).toBe(404);
  });

  it('recusa tipos e conteúdos inválidos', async () => {
    expect((await admin.put('/settings/logo', { data_url: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' })).status).toBe(400);
    expect((await admin.put('/settings/logo', { data_url: 'javascript:alert(1)' })).status).toBe(400);
    expect((await admin.put('/settings/logo', { data_url: `data:image/png;base64,${'A'.repeat(420_000)}` })).status).toBe(400);
  });

  it('só quem pode alterar configurações troca o logotipo', async () => {
    const v = app.client();
    await v.login('v@a.com', 'Senha1234');
    expect((await v.put('/settings/logo', { data_url: PNG })).status).toBe(403);
  });
});

describe('logotipo – com S3 (armazenamento simulado)', () => {
  it('envia ao bucket, expõe só uma URL da API e apaga o objeto antigo ao trocar', async () => {
    setLogoStorageForTests(memory);
    const first = await admin.put('/settings/logo', { data_url: PNG });
    expect(first.body.company.logo).toMatch(/^\/api\/settings\/logo\?v=[a-z0-9]+$/);
    expect(first.body.company.logo_key).toBeUndefined(); // chave interna não vaza
    expect(bucket.size).toBe(1);
    const key1 = [...bucket.keys()][0];
    expect(key1.startsWith('logos/co1/')).toBe(true);

    expect((await admin.getText('/settings/logo')).status).toBe(200);

    await new Promise((r) => setTimeout(r, 5)); // chave nova (timestamp)
    await admin.put('/settings/logo', { data_url: PNG });
    expect(bucket.has(key1)).toBe(false);
    expect(bucket.size).toBe(1);

    // O navegador devolve a URL ao salvar o formulário: não deve dar erro nem apagar o logotipo.
    const saved = await admin.put('/settings', { company: { trade_name: 'X', logo: first.body.company.logo } });
    expect(saved.status).toBe(200);
    expect(saved.body.company.logo).toMatch(/^\/api\/settings\/logo/);
    expect((await admin.getText('/settings/logo')).status).toBe(200);
  });

  it('isola empresas: a outra empresa não enxerga o logotipo', async () => {
    setLogoStorageForTests(memory);
    await admin.put('/settings/logo', { data_url: PNG });
    expect((await other.getText('/settings/logo')).status).toBe(404);
  });
});
