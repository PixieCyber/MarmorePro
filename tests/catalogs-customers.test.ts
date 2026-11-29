import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type ApiClient, type TestApp } from './helpers/testApp.js';

let app: TestApp;
let admin: ApiClient;
beforeAll(async () => {
  app = await startTestApp();
  await app.seedCompany('co1');
  await app.seedUser('co1', 'ADMIN', 'admin@a.com');
  admin = app.client();
  await admin.login('admin@a.com', 'Senha1234');
});
afterAll(() => app.close());

describe('clientes', () => {
  it('CRUD completo com persistência', async () => {
    const c = await admin.post('/customers', { name: '  João   da Silva ', document: '123.456.789-09', phone: '(21) 99999-1111', whatsapp: '(21) 99999-1111', email: 'JOAO@EXEMPLO.COM', city: 'Niterói', state: 'RJ' });
    expect(c.status).toBe(201);
    expect(c.body.name).toBe('João da Silva');
    expect(c.body.email).toBe('joao@exemplo.com');
    const id = c.body.id;
    expect((await admin.get(`/customers/${id}`)).body.stats.total_quotes_count).toBe(0);
    const up = await admin.put(`/customers/${id}`, { notes: 'Obra em andamento', city: 'São Gonçalo' });
    expect(up.body.notes).toBe('Obra em andamento');
    expect((await admin.get(`/customers/${id}`)).body.city).toBe('São Gonçalo');
    expect((await admin.del(`/customers/${id}`)).status).toBe(200);
    expect((await admin.get(`/customers/${id}`)).status).toBe(404);
  });

  it('busca sem diferenciar acentos/maiúsculas, filtra por cidade e status', async () => {
    await admin.post('/customers', { name: 'Conceição Arquitetura', phone: '(21) 3333-2222', city: 'Niterói' });
    await admin.post('/customers', { name: 'Marcos', phone: '(21) 3333-4444', city: 'Rio de Janeiro', active: false });
    expect((await admin.get('/customers?query=conceicao')).body.items).toHaveLength(1);
    expect((await admin.get('/customers?query=3333')).body.items).toHaveLength(2);
    expect((await admin.get('/customers?city=niter')).body.items.length).toBeGreaterThanOrEqual(1);
    expect((await admin.get('/customers?active=false')).body.items.map((c: { name: string }) => c.name)).toEqual(['Marcos']);
  });

  it('valida campos', async () => {
    expect((await admin.post('/customers', { name: '' })).status).toBe(400);
    expect((await admin.post('/customers', { name: 'X', email: 'invalido' })).status).toBe(400);
    expect((await admin.post('/customers', { name: 'X', document: 'abc' })).status).toBe(400);
    expect((await admin.post('/customers', { name: 'X', phone: 'abc' })).status).toBe(400);
  });
});

describe('catálogos (materiais, acabamentos, serviços)', () => {
  it('materiais: cadastra, atualiza preço, desativa e filtra', async () => {
    const m = (await admin.post('/materials', { name: 'Quartzo Branco', description: 'Superfície', price_per_m2: 580 })).body;
    expect(m.active).toBe(true);
    const up = (await admin.put(`/materials/${m.id}`, { price_per_m2: 620.5 })).body;
    expect(up.price_per_m2).toBe(620.5);
    expect(up.name).toBe('Quartzo Branco');
    await admin.put(`/materials/${m.id}`, { active: false });
    expect((await admin.get('/materials?active=true')).body.items.map((x: { id: string }) => x.id)).not.toContain(m.id);
    expect((await admin.get('/materials?active=false')).body.items.map((x: { id: string }) => x.id)).toContain(m.id);
    expect((await admin.post('/materials', { name: 'Ruim', price_per_m2: -1 })).status).toBe(400);
    expect((await admin.del(`/materials/${m.id}`)).status).toBe(200);
  });

  it('acabamentos e serviços: tipos de cobrança e unidade padrão', async () => {
    const f = (await admin.post('/finishes', { name: 'Polimento', pricing_type: 'POR_METRO', price: 15 })).body;
    expect(f.unit).toBe('m');
    const s = (await admin.post('/services', { name: 'Instalação', pricing_type: 'POR_M2', price: 110 })).body;
    expect(s.unit).toBe('m²');
    expect((await admin.post('/services', { name: 'Furo', pricing_type: 'INVALIDO', price: 1 })).status).toBe(400);
    expect((await admin.get('/finishes')).body.items).toHaveLength(1);
    expect((await admin.get('/services?query=instala')).body.items).toHaveLength(1);
  });

  it('paginação cobre todos os registros sem repetir', async () => {
    for (let i = 0; i < 7; i++) await admin.post('/materials', { name: `Pedra ${i}`, price_per_m2: 100 + i });
    const seen: string[] = [];
    let cursor = '';
    let pages = 0;
    do {
      const r = (await admin.get(`/materials?limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).body;
      seen.push(...r.items.map((x: { id: string }) => x.id));
      cursor = r.next_cursor || '';
      pages++;
    } while (cursor);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.length).toBe(7);
    expect(pages).toBeGreaterThanOrEqual(3);
  });
});

describe('configurações e usuários', () => {
  it('atualiza dados da empresa e padrões comerciais, que passam a valer nos novos orçamentos', async () => {
    const cust = (await admin.post('/customers', { name: 'Cli', phone: '' })).body.id;
    const mat = (await admin.post('/materials', { name: 'Granito', price_per_m2: 100 })).body.id;
    const r = await admin.put('/settings', {
      company: { trade_name: 'Nova Marmoraria', phone: '(21) 3000-0000', logo: 'data:image/png;base64,iVBORw0KGgo=' },
      settings: { default_profit_margin: 50, default_delivery_days: 'Até 5 dias úteis', default_validity_days: 30 }
    });
    expect(r.status).toBe(200);
    expect(r.body.company.trade_name).toBe('Nova Marmoraria');
    expect((await admin.get('/settings')).body.settings.default_profit_margin).toBe(50);
    const q = (await admin.post('/quotes', { customer_id: cust, items: [{ material_id: mat, description: 'P', quantity: 1, length_cm: 100, width_cm: 100 }] })).body;
    expect(q.profit_margin).toBe(50);
    expect(q.final_total).toBe(200); // custo 100 / (1 - 0,5)
    expect(q.delivery_deadline).toBe('Até 5 dias úteis');
    expect((await admin.put('/settings', { company: { logo: 'javascript:alert(1)' } })).status).toBe(400);
    expect((await admin.put('/settings', { settings: { default_profit_margin: 120 } })).status).toBe(400);
  });

  it('administração de usuários: cria, desativa e protege o último administrador', async () => {
    const created = await admin.post('/users', { name: 'Novo', email: 'novo@a.com', role: 'VENDEDOR', password: 'Inicial123' });
    expect(created.status).toBe(201);
    expect(created.body.must_change_password).toBe(true);
    expect(JSON.stringify(created.body)).not.toContain('hash');
    const u = app.client();
    expect((await u.login('novo@a.com', 'Inicial123')).body.user.must_change_password).toBe(true);
    await admin.put(`/users/${created.body.id}`, { active: false });
    expect((await u.get('/auth/me')).status).toBe(401);
    expect((await app.client().login('novo@a.com', 'Inicial123')).status).toBe(401);

    const me = (await admin.get('/auth/me')).body.user;
    expect((await admin.put(`/users/${me.id}`, { active: false })).status).toBe(400);
    expect((await admin.put(`/users/${me.id}`, { role: 'VENDEDOR' })).status).toBe(400);
  });
});
