import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getItem } from '../backend/database/ops.js';
import { importMarmorariaBackup } from '../scripts/migration/import-marmoraria-backup.js';
import { startTestApp, type ApiClient, type TestApp } from './helpers/testApp.js';

const SRC = 'comp-local';
let app: TestApp;
let adminA: ApiClient, adminB: ApiClient;
let quoteId: string;

const when = '2026-12-01T10:00:00.000Z';
const offcut = (id: string, over: Record<string, unknown> = {}) => ({
  PK: `C#${SRC}`, SK: `OFF#${id}`, _type: 'OFFCUT', id, company_id: SRC, label: 'Sobra da cozinha',
  width_mm: 1200, height_mm: 800, qty: 2, grain: 'horizontal', created_at: when, updated_at: when, ...over
});
const plan = (qid: string, over: Record<string, unknown> = {}) => ({
  PK: `C#${SRC}#Q#${qid}`, SK: 'CUT#PLAN', _type: 'CUTTING_PLAN', company_id: SRC, quote_id: qid, quote_number: 'ORC-2026-001',
  config: { sheet_width_cm: 300, sheet_height_cm: 180, kerf_mm: 4, trim_mm: 10, algorithm: 'auto' },
  pieces: [{ id: 'p1', label: 'Bancada', width: 2500, height: 600, qty: 1, rotate: true }],
  sheet_count: 1, utilization: 0.5, created_at: when, updated_at: when,
  GSI1PK: `C#${SRC}#CUTPLANS`, GSI1SK: `${when}#${qid}`, ...over
});
const backup = (...items: Record<string, unknown>[]) => ({
  format: 'marmorepro-backup', version: 1,
  table: Object.fromEntries(items.map((i, n) => [`k${n}`, i]))
});
const perfil = { PK: `C#${SRC}`, SK: 'PROFILE', _type: 'COMPANY', id: SRC, name: 'Empresa do navegador' };
const usuario = { PK: `C#${SRC}`, SK: 'USER#local', _type: 'USER', id: 'local', email: 'x@x.com' };

beforeAll(async () => {
  app = await startTestApp();
  await app.seedCompany('coA');
  await app.seedCompany('coB');
  await app.seedUser('coA', 'ADMIN', 'admin@a.com');
  await app.seedUser('coB', 'ADMIN', 'admin@b.com');
  [adminA, adminB] = [app.client(), app.client()];
  await adminA.login('admin@a.com', 'Senha1234');
  await adminB.login('admin@b.com', 'Senha1234');
  const cust = (await adminA.post('/customers', { name: 'Maria', phone: '(21) 98888-7777' })).body.id;
  const mat = (await adminA.post('/materials', { name: 'Granito', price_per_m2: 300 })).body.id;
  quoteId = (await adminA.post('/quotes', { customer_id: cust, items: [{ material_id: mat, description: 'Bancada', quantity: 1, length_cm: 200, width_cm: 60 }] })).body.id;
});
afterAll(() => app.close());

describe('importação do backup do marmoraria (escopo corte)', () => {
  it('importa sobras e planos, troca a empresa e não duplica ao repetir', async () => {
    const b = backup(perfil, usuario, offcut('off_1'), plan(quoteId));
    const r1 = await importMarmorariaBackup(b, { empresa: 'coA' });
    expect(r1.resumo.sobras).toMatchObject({ lidos: 1, importados: 1 });
    expect(r1.resumo.planos).toMatchObject({ lidos: 1, importados: 1 });
    expect(r1.ignorados_fora_do_escopo).toBe(2); // perfil e usuário nunca entram
    expect(r1.erros).toEqual([]);

    // aparece pela API da empresa certa, já com o id da empresa trocado
    expect((await adminA.get('/offcuts')).body.items.map((o: { id: string }) => o.id)).toContain('off_1');
    expect((await adminA.get(`/quotes/${quoteId}/cutting-plan`)).body).toMatchObject({ quote_id: quoteId, sheet_count: 1 });
    expect((await adminA.get('/cutting-plans')).body.items.some((p: { quote_id: string }) => p.quote_id === quoteId)).toBe(true);
    // a outra empresa não vê nada
    expect((await adminB.get('/offcuts')).body.items).toHaveLength(0);
    expect((await adminB.get('/cutting-plans')).body.items).toHaveLength(0);
    // nada ficou gravado com a empresa antiga
    expect(await getItem({ PK: `C#${SRC}`, SK: 'OFF#off_1' })).toBeUndefined();
    expect(await getItem({ PK: 'C#coA', SK: 'PROFILE' })).toMatchObject({ name: expect.not.stringContaining('navegador') });

    const r2 = await importMarmorariaBackup(b, { empresa: 'coA' });
    expect(r2.resumo.sobras).toMatchObject({ importados: 0, ja_existentes: 1 });
    expect(r2.resumo.planos).toMatchObject({ importados: 0, ja_existentes: 1 });
    expect((await adminA.get('/offcuts')).body.items.filter((o: { id: string }) => o.id === 'off_1')).toHaveLength(1);
  });

  it('não sobrescreve uma sobra que já existe com o mesmo id', async () => {
    await importMarmorariaBackup(backup(offcut('off_2', { qty: 7 })), { empresa: 'coA' });
    await importMarmorariaBackup(backup(offcut('off_2', { qty: 99 })), { empresa: 'coA' });
    const o = (await adminA.get('/offcuts')).body.items.find((x: { id: string }) => x.id === 'off_2');
    expect(o.qty).toBe(7);
  });

  it('plano de orçamento que não existe no destino vai para o relatório e não é gravado', async () => {
    const r = await importMarmorariaBackup(backup(plan('q_inexistente')), { empresa: 'coA' });
    expect(r.resumo.planos).toMatchObject({ importados: 0, ignorados: 1 });
    expect(r.erros[0].mensagem).toContain('não existe na empresa de destino');
    expect(await getItem({ PK: 'C#coA#Q#q_inexistente', SK: 'CUT#PLAN' })).toBeUndefined();
  });

  it('dry-run não grava nada', async () => {
    const r = await importMarmorariaBackup(backup(offcut('off_dry')), { empresa: 'coA', dryRun: true });
    expect(r.modo).toBe('dry-run');
    expect(r.resumo.sobras.importados).toBe(1);
    expect(await getItem({ PK: 'C#coA', SK: 'OFF#off_dry' })).toBeUndefined();
  });

  it('registros inválidos são recusados', async () => {
    const r = await importMarmorariaBackup(backup(offcut('off_ruim', { width_mm: 'x' })), { empresa: 'coA' });
    expect(r.resumo.sobras).toMatchObject({ importados: 0, ignorados: 1 });
  });
});

describe('importação do backup do marmoraria (escopo tudo)', () => {
  it('traz clientes, materiais e orçamentos com pagamentos para a empresa de destino', async () => {
    const q = 'q_novo';
    const b = backup(
      { PK: `C#${SRC}`, SK: 'CUST#c_9', _type: 'CUSTOMER', id: 'c_9', company_id: SRC, name: 'Cliente do navegador' },
      { PK: `C#${SRC}`, SK: 'MAT#m_9', _type: 'MATERIAL', id: 'm_9', company_id: SRC, name: 'Mármore', price_per_m2: 500 },
      { PK: `C#${SRC}#Q#${q}`, SK: 'META', _type: 'QUOTE', id: q, company_id: SRC, quote_number: 'ORC-2026-777', customer_id: 'c_9', GSI1PK: `C#${SRC}#QUOTES`, GSI1SK: `2026-12-01#${q}` },
      { PK: `C#${SRC}#Q#${q}`, SK: 'PAY#p_1', _type: 'PAYMENT', id: 'p_1', company_id: SRC, GSI1PK: `C#${SRC}#PAYMENTS`, GSI1SK: `2026-12-05#p_1` },
      plan(q),
      { PK: `C#${SRC}`, SK: 'COUNTER#QUOTE#2026', count: 5 },
      { PK: `C#${SRC}`, SK: 'SETTINGS', default_profit_margin: 99 }
    );
    const r = await importMarmorariaBackup(b, { empresa: 'coB', escopo: 'tudo' });
    expect(r.resumo.clientes.importados).toBe(1);
    expect(r.resumo.materiais.importados).toBe(1);
    expect(r.resumo.orcamentos.importados).toBe(1);
    expect(r.resumo.pagamentos.importados).toBe(1);
    expect(r.resumo.planos.importados).toBe(1);
    expect(r.ignorados_fora_do_escopo).toBe(2); // contador e configurações

    expect((await adminB.get('/customers/c_9')).body).toMatchObject({ name: 'Cliente do navegador' });
    expect((await adminB.get('/materials')).body.items.map((m: { id: string }) => m.id)).toContain('m_9');
    expect((await adminA.get('/customers/c_9')).status).toBe(404); // outra empresa não vê
    expect(await getItem({ PK: 'C#coB#Q#q_novo', SK: 'META' })).toMatchObject({ company_id: 'coB', GSI1PK: 'C#coB#QUOTES' });
    expect(await getItem({ PK: 'C#coB', SK: 'SETTINGS' })).not.toMatchObject({ default_profit_margin: 99 });
  });

  it('avisa quando o número do orçamento já existe no destino', async () => {
    const existente = (await adminA.get(`/quotes/${quoteId}`)).body.quote_number;
    const b = backup({ PK: `C#${SRC}#Q#q_dup`, SK: 'META', _type: 'QUOTE', id: 'q_dup', quote_number: existente, GSI1PK: `C#${SRC}#QUOTES`, GSI1SK: 'x' });
    const r = await importMarmorariaBackup(b, { empresa: 'coA', escopo: 'tudo', dryRun: true });
    expect(r.avisos.join(' ')).toContain(existente);
  });
});

describe('proteções', () => {
  it('recusa arquivo que não é backup e empresa de destino inexistente', async () => {
    await expect(importMarmorariaBackup({ foo: 1 }, { empresa: 'coA' })).rejects.toThrow('inválido');
    await expect(importMarmorariaBackup(backup(offcut('x')), { empresa: 'nao-existe' })).rejects.toThrow('não existe');
  });
});

describe('backup real gerado pelo app marmoraria', () => {
  it('importa tudo para uma empresa nova e o orçamento abre com o plano pela API', async () => {
    const { readFileSync } = await import('node:fs');
    const real = JSON.parse(readFileSync('tests/fixtures/backup-marmoraria.json', 'utf8'));
    await app.seedCompany('coNova');
    await app.seedUser('coNova', 'ADMIN', 'admin@nova.com');
    const nova = app.client();
    await nova.login('admin@nova.com', 'Senha1234');

    const dry = await importMarmorariaBackup(real, { empresa: 'coNova', escopo: 'tudo', dryRun: true });
    expect(dry.erros).toEqual([]);
    expect(dry.resumo.orcamentos.importados).toBe(1);

    const r = await importMarmorariaBackup(real, { empresa: 'coNova', escopo: 'tudo' });
    expect(r.erros).toEqual([]);
    expect(r.resumo).toMatchObject({ clientes: { importados: 1 }, materiais: { importados: 1 }, sobras: { importados: 1 }, planos: { importados: 1 }, orcamentos: { importados: 1 }, pagamentos: { importados: 2 } });

    const quotes = (await nova.get('/quotes')).body.items as { id: string; quote_number: string }[];
    expect(quotes).toHaveLength(1);
    expect((await nova.get(`/quotes/${quotes[0].id}`)).status).toBe(200);
    expect((await nova.get(`/quotes/${quotes[0].id}/cutting-plan`)).body).toMatchObject({ sheet_count: 1 });
    expect((await nova.get('/offcuts')).body.items).toHaveLength(1);
    expect((await nova.get('/customers')).body.items).toHaveLength(1);
  });
});
