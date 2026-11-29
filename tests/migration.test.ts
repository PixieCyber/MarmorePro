import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrateJson } from '../scripts/migration/migrate-json.js';
import { startTestApp, type ApiClient, type TestApp } from './helpers/testApp.js';

const legacy = JSON.parse(readFileSync('data/marmoraria_db.json', 'utf8'));
let app: TestApp;

beforeAll(async () => {
  app = await startTestApp();
});
afterAll(() => app.close());

describe('migração do JSON legado para o DynamoDB', () => {
  it('dry-run valida sem gravar', async () => {
    const r = await migrateJson(legacy, { dryRun: true });
    expect(r.erros).toEqual([]);
    expect(r.resumo.quotes.importados).toBe(2);
    const c = app.client();
    expect((await c.login('admin@marmoraria.com', 'admin123')).status).toBe(401); // nada foi gravado
  });

  it('importa tudo preservando ids, relacionamentos e senhas', async () => {
    const r = await migrateJson(legacy);
    expect(r.erros).toEqual([]);
    expect(r.resumo).toMatchObject({
      companies: { lidos: 1, importados: 1 }, users: { lidos: 3, importados: 3 }, customers: { lidos: 3, importados: 3 },
      materials: { lidos: 6, importados: 6 }, finishes: { lidos: 7, importados: 7 }, services: { lidos: 6, importados: 6 },
      settings: { importados: 1 }, quotes: { lidos: 2, importados: 2 }, payments: { lidos: 5, importados: 5 },
      installations: { lidos: 2, importados: 2 }, audit_logs: { importados: 3 }
    });
  });

  describe('dados importados via API', () => {
    let admin: ApiClient;
    beforeAll(async () => {
      admin = app.client();
      const l = await admin.login('admin@marmoraria.com', 'admin123'); // hash original preservado
      expect(l.status).toBe(200);
      expect(l.body.user.must_change_password).toBe(true); // senha padrão detectada
    });

    it('preserva identificadores e relacionamentos', async () => {
      const q = (await admin.get('/quotes/q-ref-001')).body;
      expect(q.quote_number).toBe('ORC-2026-001');
      expect(q.customer.id).toBe('cli-001');
      expect(q.customer.name).toBe('Jelnit Engenharia e Reformas');
      expect(q.items).toHaveLength(4);
      expect(q.items[0].material_id).toBe('mat-001');
      expect(q.final_total).toBe(270); // valor histórico preservado
      expect(q.payments.map((p: { id: string }) => p.id).sort()).toEqual(['pay-001', 'pay-002']);
      expect(q.payments.find((p: { id: string }) => p.id === 'pay-001').status).toBe('PAGO');
      expect(q.installation.id).toBe('inst-001');
      expect((await admin.get('/customers/cli-002')).body.quotes[0].id).toBe('q-sample-002');
      const mats = (await admin.get('/materials')).body.items;
      expect(mats.map((m: { id: string }) => m.id)).toContain('mat-004');
    });

    it('financeiro e dashboard refletem os dados importados', async () => {
      const f = (await admin.get('/finance')).body;
      expect(f.payments).toHaveLength(5);
      expect(f.summary.total_received).toBe(135);
      const d = (await admin.get('/dashboard?months=36')).body;
      expect(d.cards.total_quotes).toBe(2);
    });

    it('novos orçamentos continuam a numeração sem colidir (ORC-2026-003)', async () => {
      const r = await admin.post('/quotes', { customer_id: 'cli-001', issue_date: '2026-09-25', items: [{ material_id: 'mat-001', description: 'Nova', quantity: 1, length_cm: 100, width_cm: 50 }] });
      expect(r.status).toBe(201);
      expect(r.body.quote_number).toBe('ORC-2026-003');
    });
  });

  it('é idempotente: reexecutar não duplica nem sobrescreve', async () => {
    const admin = app.client();
    await admin.login('admin@marmoraria.com', 'admin123');
    await admin.put('/customers/cli-001', { notes: 'Alterado após a migração' });
    const before = (await admin.get('/quotes?limit=200')).body.items.length;

    const again = await migrateJson(legacy);
    expect(again.erros).toEqual([]);
    for (const [name, rep] of Object.entries(again.resumo)) {
      expect(rep.importados, name).toBe(0);
      if (name !== 'audit_logs' || rep.lidos) expect(rep.ja_existentes, name).toBe(rep.lidos);
    }
    expect((await admin.get('/quotes?limit=200')).body.items.length).toBe(before);
    expect((await admin.get('/customers/cli-001')).body.notes).toBe('Alterado após a migração'); // não sobrescreveu
    expect((await admin.get('/finance')).body.payments).toHaveLength(5 + 2); // 5 originais + 2 do orçamento 003
  });

  it('relatório aponta registros inválidos e referências quebradas sem interromper o restante', async () => {
    const broken = structuredClone(legacy);
    broken.quotes[1].id = 'q-novo';
    broken.quotes[1].customer_id = 'cli-inexistente';
    broken.materials.push({ id: 'mat-ruim', company_id: 'comp-001', name: '', price_per_m2: -5, active: true, created_at: 'x', updated_at: 'x' });
    broken.payments.push({ id: 'pay-orfao', quote_id: 'q-nao-existe', description: 'x', amount: 10, due_date: '2026-01-01', status: 'PENDENTE' });
    const r = await migrateJson(broken, { dryRun: true });
    const msgs = r.erros.map((e) => `${e.entidade}:${e.id}`);
    expect(msgs).toEqual(expect.arrayContaining(['quotes:q-novo', 'materials:mat-ruim', 'payments:pay-orfao']));
    expect(r.resumo.quotes.invalidos).toBe(1);
    expect(r.resumo.quotes.importados).toBe(1);
  });
});
