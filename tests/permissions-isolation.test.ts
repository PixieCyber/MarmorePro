import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type ApiClient, type TestApp } from './helpers/testApp.js';

let app: TestApp;
let admin: ApiClient, orc: ApiClient, vend: ApiClient, otherAdmin: ApiClient;
let customerId: string, materialId: string, quoteId: string;

const quoteBody = (customer_id: string, material_id: string) => ({
  customer_id,
  items: [{ material_id, description: 'Bancada', quantity: 1, length_cm: 200, width_cm: 60 }]
});

beforeAll(async () => {
  app = await startTestApp();
  await app.seedCompany('coA');
  await app.seedCompany('coB');
  await app.seedUser('coA', 'ADMIN', 'admin@a.com');
  await app.seedUser('coA', 'ORCAMENTISTA', 'orc@a.com');
  await app.seedUser('coA', 'VENDEDOR', 'vend@a.com');
  await app.seedUser('coB', 'ADMIN', 'admin@b.com');
  [admin, orc, vend, otherAdmin] = [app.client(), app.client(), app.client(), app.client()];
  await admin.login('admin@a.com', 'Senha1234');
  await orc.login('orc@a.com', 'Senha1234');
  await vend.login('vend@a.com', 'Senha1234');
  await otherAdmin.login('admin@b.com', 'Senha1234');

  customerId = (await admin.post('/customers', { name: 'Cliente A', phone: '(21) 99999-0000' })).body.id;
  materialId = (await admin.post('/materials', { name: 'Granito A', price_per_m2: 200 })).body.id;
  quoteId = (await admin.post('/quotes', quoteBody(customerId, materialId))).body.id;
});
afterAll(() => app.close());

describe('permissões por perfil (verificadas no servidor)', () => {
  it('VENDEDOR: cria clientes/orçamentos, mas não exclui nem altera catálogo, pagamentos, configurações, auditoria ou usuários', async () => {
    expect((await vend.post('/customers', { name: 'Novo Cliente', phone: '' })).status).toBe(201);
    expect((await vend.post('/quotes', quoteBody(customerId, materialId))).status).toBe(201);
    expect((await vend.get('/materials')).status).toBe(200);

    expect((await vend.post('/materials', { name: 'X', price_per_m2: 1 })).status).toBe(403);
    expect((await vend.del(`/customers/${customerId}`)).status).toBe(403);
    expect((await vend.del(`/quotes/${quoteId}`)).status).toBe(403);
    expect((await vend.put('/settings', { settings: { default_profit_margin: 10 } })).status).toBe(403);
    expect((await vend.get('/audit-logs')).status).toBe(403);
    expect((await vend.get('/users')).status).toBe(403);
    expect((await vend.patch('/finance/payments/qualquer/status', { status: 'PAGO' })).status).toBe(403);
  });

  it('ORCAMENTISTA: gerencia catálogo e exclui orçamentos, mas não configurações/auditoria/usuários', async () => {
    const m = await orc.post('/materials', { name: 'Granito B', price_per_m2: 250 });
    expect(m.status).toBe(201);
    expect((await orc.del(`/materials/${m.body.id}`)).status).toBe(403); // excluir catálogo = ADMIN
    expect((await orc.put('/settings', { settings: { default_profit_margin: 10 } })).status).toBe(403);
    expect((await orc.get('/audit-logs')).status).toBe(403);
    expect((await orc.get('/users')).status).toBe(403);
  });

  it('ADMIN acessa tudo', async () => {
    expect((await admin.get('/audit-logs')).status).toBe(200);
    expect((await admin.get('/users')).status).toBe(200);
    expect((await admin.put('/settings', { settings: { default_profit_margin: 40 } })).status).toBe(200);
  });

  it('o perfil vem do banco: rebaixar o usuário vale imediatamente', async () => {
    const id = await app.seedUser('coA', 'ADMIN', 'promovido@a.com');
    const c = app.client();
    await c.login('promovido@a.com', 'Senha1234');
    expect((await c.get('/audit-logs')).status).toBe(200);
    expect((await admin.put(`/users/${id}`, { role: 'VENDEDOR' })).status).toBe(200);
    expect((await c.get('/audit-logs')).status).toBe(401); // sessão derrubada
    const again = app.client();
    await again.login('promovido@a.com', 'Senha1234');
    expect((await again.get('/audit-logs')).status).toBe(403);
  });
});

describe('isolamento entre empresas', () => {
  it('empresa B não enxerga nem altera dados da empresa A, mesmo conhecendo os IDs', async () => {
    expect((await otherAdmin.get(`/customers/${customerId}`)).status).toBe(404);
    expect((await otherAdmin.put(`/customers/${customerId}`, { name: 'Invadido' })).status).toBe(404);
    expect((await otherAdmin.del(`/customers/${customerId}`)).status).toBe(404);
    expect((await otherAdmin.put(`/materials/${materialId}`, { price_per_m2: 1 })).status).toBe(404);
    expect((await otherAdmin.del(`/materials/${materialId}`)).status).toBe(404);
    expect((await otherAdmin.get(`/quotes/${quoteId}`)).status).toBe(404);
    expect((await otherAdmin.put(`/quotes/${quoteId}`, { notes: 'x' })).status).toBe(404);
    expect((await otherAdmin.patch(`/quotes/${quoteId}/status`, { status: 'APROVADO' })).status).toBe(404);
    expect((await otherAdmin.post(`/quotes/${quoteId}/duplicate`)).status).toBe(404);
    expect((await otherAdmin.del(`/quotes/${quoteId}`)).status).toBe(404);

    const a = await admin.get(`/customers/${customerId}`);
    expect(a.body.name).toBe('Cliente A');
  });

  it('listagens da empresa B não trazem registros da A', async () => {
    for (const path of ['/customers', '/materials', '/finishes', '/services', '/quotes', '/installations', '/finance']) {
      const r = await otherAdmin.get(path);
      expect(r.status).toBe(200);
      const list = r.body.items ?? r.body.payments;
      expect(list).toEqual([]);
    }
    const dash = await otherAdmin.get('/dashboard');
    expect(dash.body.cards.total_quotes).toBe(0);
    const audit = await otherAdmin.get('/audit-logs');
    expect(JSON.stringify(audit.body.items)).not.toContain(quoteId);
  });

  it('não é possível criar orçamento usando cliente/material de outra empresa', async () => {
    const cOther = (await otherAdmin.post('/customers', { name: 'Cliente B', phone: '' })).body.id;
    const mOther = (await otherAdmin.post('/materials', { name: 'Granito B', price_per_m2: 100 })).body.id;
    expect((await otherAdmin.post('/quotes', quoteBody(customerId, mOther))).status).toBe(400); // cliente de A
    expect((await otherAdmin.post('/quotes', quoteBody(cOther, materialId))).status).toBe(400); // material de A
    expect((await otherAdmin.post('/quotes', quoteBody(cOther, mOther))).status).toBe(201);
  });

  it('pagamentos e instalações de outra empresa são inacessíveis', async () => {
    const q = (await admin.get(`/quotes/${quoteId}`)).body;
    const payId = q.payments[0].id;
    expect((await otherAdmin.patch(`/finance/payments/${payId}/status`, { status: 'PAGO' })).status).toBe(404);
    expect((await otherAdmin.post('/installations', { quote_id: quoteId, scheduled_date: '2026-12-01' })).status).toBe(404);
  });

  it('cursor de paginação adulterado é rejeitado', async () => {
    const r = await admin.get('/customers?limit=1&cursor=eyJmb28iOiJiYXIifQ.assinaturafalsa');
    expect(r.status).toBe(400);
  });

  it('e-mail é único globalmente (não é possível criar usuário duplicado em outra empresa)', async () => {
    const r = await otherAdmin.post('/users', { name: 'Dup', email: 'admin@a.com', role: 'VENDEDOR', password: 'Senha1234' });
    expect(r.status).toBe(409);
  });
});
