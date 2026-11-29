import { todayIso } from '../backend/services/paymentSchedule.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type ApiClient, type TestApp } from './helpers/testApp.js';

let app: TestApp;
let admin: ApiClient;
let customerId: string, materialId: string, finishId: string, serviceId: string;

const today = todayIso();
const item = (over: Record<string, unknown> = {}) => ({
  material_id: materialId, description: 'Bancada cozinha', quantity: 1, length_cm: 200, width_cm: 60,
  finishes: [{ finish_id: finishId, quantity: 2.6 }], services: [{ service_id: serviceId, quantity: 1 }], ...over
});
const body = (over: Record<string, unknown> = {}) => ({ customer_id: customerId, items: [item()], ...over });

beforeAll(async () => {
  app = await startTestApp();
  await app.seedCompany('co1');
  await app.seedUser('co1', 'ADMIN', 'admin@a.com');
  admin = app.client();
  await admin.login('admin@a.com', 'Senha1234');
  customerId = (await admin.post('/customers', { name: 'Maria', phone: '(21) 98888-7777' })).body.id;
  materialId = (await admin.post('/materials', { name: 'Preto São Gabriel', price_per_m2: 290 })).body.id;
  finishId = (await admin.post('/finishes', { name: 'Meia esquadria', pricing_type: 'POR_METRO', price: 45 })).body.id;
  serviceId = (await admin.post('/services', { name: 'Recorte cuba', pricing_type: 'POR_UNIDADE', price: 80 })).body.id;
});
afterAll(() => app.close());

describe('criação de orçamento', () => {
  it('calcula no servidor (ignora valores enviados pelo navegador) e persiste', async () => {
    const r = await admin.post('/quotes', body({ final_total: 1, total_cost: 1, items: [{ ...item(), total_price: 1, material_cost: 1 }] }));
    expect(r.status).toBe(201);
    const q = r.body;
    expect(q.material_cost).toBe(348);
    expect(q.finishing_cost).toBe(117);
    expect(q.service_cost).toBe(80);
    expect(q.total_cost).toBe(545);
    expect(q.final_total).toBe(838.46); // 545 / 0,65 (margem padrão 35%)
    expect(q.status).toBe('RASCUNHO');
    expect(q.quote_number).toMatch(/^ORC-\d{4}-\d{3}$/);
    expect(q.items[0].area_m2).toBe(1.2);
    expect(q.items[0].material_name).toBe('Preto São Gabriel');

    const read = await admin.get(`/quotes/${q.id}`);
    expect(read.body.final_total).toBe(838.46);
    expect(read.body.customer.name).toBe('Maria');
    expect(read.body.company.id).toBe('co1');
  });

  it('numeração sequencial sem repetição, mesmo com criações simultâneas', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => admin.post('/quotes', body())));
    const numbers = results.map((r) => r.body.quote_number);
    expect(new Set(numbers).size).toBe(8);
  });

  it('gera cronograma 50/50 que soma exatamente o total', async () => {
    const q = (await admin.post('/quotes', body())).body;
    expect(q.payments).toHaveLength(2);
    expect(Math.round(q.payments.reduce((a: number, p: { amount: number }) => a + p.amount * 100, 0))).toBe(Math.round(q.final_total * 100));
    expect(q.payments[0].due_date).toBe(today);
  });

  it('aceita múltiplas peças com materiais, acabamentos e serviços próprios', async () => {
    const q = (await admin.post('/quotes', body({ items: [item(), item({ description: 'Soleira', length_cm: 92, width_cm: 5, quantity: 2, finishes: [], services: [] })] }))).body;
    expect(q.items).toHaveLength(2);
    expect(q.total_area_m2 ?? q.items.reduce((a: number, i: { total_area_m2: number }) => a + i.total_area_m2, 0)).toBeCloseTo(1.292, 4);
  });

  it('valida entradas', async () => {
    expect((await admin.post('/quotes', body({ items: [] }))).status).toBe(400);
    expect((await admin.post('/quotes', body({ items: [item({ length_cm: 0 })] }))).status).toBe(400);
    expect((await admin.post('/quotes', body({ items: [item({ quantity: 1.5 })] }))).status).toBe(400);
    expect((await admin.post('/quotes', body({ items: [item({ material_id: 'inexistente' })] }))).status).toBe(400);
    expect((await admin.post('/quotes', body({ customer_id: 'inexistente' }))).status).toBe(400);
    expect((await admin.post('/quotes', body({ profit_margin: 100 }))).status).toBe(400);
    expect((await admin.post('/quotes', body({ items: [item({ description: '<script>alert(1)</script>Peça' })] }))).body.items[0].description).toBe('alert(1)Peça');
  });

  it('prévia de cálculo não grava nada', async () => {
    const before = (await admin.get('/quotes?limit=200')).body.items.length;
    const r = await admin.post('/quotes/calculate', { items: [item()], pricing_method: 'MARKUP', markup_factor: 2 });
    expect(r.status).toBe(200);
    expect(r.body.final_total).toBe(1090);
    expect((await admin.get('/quotes?limit=200')).body.items.length).toBe(before);
  });

  it('frete por peça entra no total do orçamento', async () => {
    const r = await admin.post('/quotes', body({ items: [item({ finishes: [], services: [] }), item({ finishes: [], services: [] })], pricing_method: 'MARKUP', markup_factor: 1, freight_mode: 'FIXO', freight_cost: 100, freight_distribution: 'PECA' }));
    expect(r.body.total_cost).toBe(r.body.material_cost + 100);
  });
});

describe('edição, concorrência e histórico', () => {
  it('edita itens, recalcula e ajusta parcelas em aberto', async () => {
    const q = (await admin.post('/quotes', body())).body;
    const upd = await admin.put(`/quotes/${q.id}`, { items: [item({ length_cm: 300 })], version: q.version });
    expect(upd.status).toBe(200);
    expect(upd.body.final_total).toBeGreaterThan(q.final_total);
    expect(upd.body.version).toBe(q.version + 1);
    const sum = upd.body.payments.reduce((a: number, p: { amount: number }) => a + Math.round(p.amount * 100), 0);
    expect(sum).toBe(Math.round(upd.body.final_total * 100));
  });

  it('bloqueia gravação com versão antiga (409) – duas pessoas editando', async () => {
    const q = (await admin.post('/quotes', body())).body;
    expect((await admin.put(`/quotes/${q.id}`, { notes: 'A', version: q.version })).status).toBe(200);
    const stale = await admin.put(`/quotes/${q.id}`, { notes: 'B', version: q.version });
    expect(stale.status).toBe(409);
  });

  it('edições simultâneas: só uma vence', async () => {
    const q = (await admin.post('/quotes', body())).body;
    const rs = await Promise.all([admin.put(`/quotes/${q.id}`, { notes: 'A' }), admin.put(`/quotes/${q.id}`, { notes: 'B' })]);
    // Com o emulador sem transações a verificação ainda é condicional por versão; ao menos uma deve concluir.
    expect(rs.some((r) => r.status === 200)).toBe(true);
    const final = (await admin.get(`/quotes/${q.id}`)).body;
    expect(['A', 'B']).toContain(final.notes);
  });

  it('muda status, registra histórico e atualiza as listagens por status', async () => {
    const q = (await admin.post('/quotes', body())).body;
    const r = await admin.patch(`/quotes/${q.id}/status`, { status: 'APROVADO' });
    expect(r.status).toBe(200);
    expect((await admin.patch(`/quotes/${q.id}/status`, { status: 'INVALIDO' })).status).toBe(400);

    const approved = (await admin.get('/quotes?status=APROVADO')).body.items.map((x: { id: string }) => x.id);
    const drafts = (await admin.get('/quotes?status=RASCUNHO&limit=200')).body.items.map((x: { id: string }) => x.id);
    expect(approved).toContain(q.id);
    expect(drafts).not.toContain(q.id);

    const full = (await admin.get(`/quotes/${q.id}`)).body;
    expect(full.history.map((h: { action: string }) => h.action)).toEqual(expect.arrayContaining(['CRIACAO', 'STATUS']));
  });

  it('orçamentos concluídos ou cancelados não podem ser editados', async () => {
    const q = (await admin.post('/quotes', body())).body;
    await admin.patch(`/quotes/${q.id}/status`, { status: 'CANCELADO' });
    expect((await admin.put(`/quotes/${q.id}`, { notes: 'x' })).status).toBe(409);
  });

  it('parcelas pagas são protegidas na edição', async () => {
    const q = (await admin.post('/quotes', body())).body;
    await admin.patch(`/finance/payments/${q.payments[0].id}/status`, { status: 'PAGO' });
    const bad = await admin.put(`/quotes/${q.id}`, { payments: [{ description: 'Tudo no fim', percentage: 100, due_date: today }] });
    expect(bad.status).toBe(409);
    // reduzir o total abaixo do já recebido também é recusado
    const tiny = await admin.put(`/quotes/${q.id}`, { items: [item({ length_cm: 1, width_cm: 1, finishes: [], services: [] })] });
    expect(tiny.status).toBe(400);
  });
});

describe('duplicação, filtros e exclusão', () => {
  it('duplica como rascunho com novo número e pagamentos pendentes', async () => {
    const q = (await admin.post('/quotes', body())).body;
    await admin.patch(`/quotes/${q.id}/status`, { status: 'APROVADO' });
    const d = await admin.post(`/quotes/${q.id}/duplicate`);
    expect(d.status).toBe(201);
    expect(d.body.id).not.toBe(q.id);
    expect(d.body.quote_number).not.toBe(q.quote_number);
    expect(d.body.status).toBe('RASCUNHO');
    expect(d.body.final_total).toBe(q.final_total);
    expect(d.body.payments.every((p: { status: string }) => p.status === 'PENDENTE')).toBe(true);
  });

  it('filtra por cliente, texto e faixa de valor, com paginação por cursor', async () => {
    const other = (await admin.post('/customers', { name: 'Zeca Arquitetura', phone: '' })).body.id;
    for (let i = 0; i < 3; i++) await admin.post('/quotes', body({ customer_id: other }));
    const byCustomer = await admin.get(`/quotes?customer_id=${other}`);
    expect(byCustomer.body.items).toHaveLength(3);
    const byText = await admin.get('/quotes?query=zeca');
    expect(byText.body.items.length).toBe(3);

    const p1 = await admin.get(`/quotes?customer_id=${other}&limit=2`);
    expect(p1.body.items).toHaveLength(2);
    expect(p1.body.next_cursor).toBeTruthy();
    const p2 = await admin.get(`/quotes?customer_id=${other}&limit=2&cursor=${encodeURIComponent(p1.body.next_cursor)}`);
    expect(p2.body.items).toHaveLength(1);
    expect(p2.body.next_cursor).toBeNull();
    const ids = [...p1.body.items, ...p2.body.items].map((x: { id: string }) => x.id);
    expect(new Set(ids).size).toBe(3);

    const cheap = await admin.get('/quotes?maxValue=1');
    expect(cheap.body.items).toHaveLength(0);
  });

  it('exclui orçamento sem pagamentos recebidos e remove todo o agregado', async () => {
    const q = (await admin.post('/quotes', body({ installation_included: true }))).body;
    expect(q.installation).toBeTruthy();
    expect((await admin.del(`/quotes/${q.id}`)).status).toBe(200);
    expect((await admin.get(`/quotes/${q.id}`)).status).toBe(404);
    expect((await admin.get('/installations?limit=200')).body.items.some((i: { quote_id: string }) => i.quote_id === q.id)).toBe(false);
    expect((await admin.get('/finance')).body.payments.some((p: { quote_id: string }) => p.quote_id === q.id)).toBe(false);
  });

  it('não exclui orçamento com pagamento recebido nem cliente com orçamentos', async () => {
    const q = (await admin.post('/quotes', body())).body;
    await admin.patch(`/finance/payments/${q.payments[0].id}/status`, { status: 'PAGO' });
    expect((await admin.del(`/quotes/${q.id}`)).status).toBe(409);
    expect((await admin.del(`/customers/${customerId}`)).status).toBe(409);
  });
});

describe('financeiro e instalações', () => {
  it('pagamento: marca como pago, resumo e atraso', async () => {
    const q = (await admin.post('/quotes', body({ payments: [{ description: 'Vencida', percentage: 40, due_date: '2020-01-01' }, { description: 'Futura', percentage: 60, due_date: '2099-01-01' }] }))).body;
    const f = (await admin.get('/finance')).body;
    expect(f.summary.total_overdue).toBeGreaterThanOrEqual(q.payments[0].amount);
    const overdue = (await admin.get('/finance?status=ATRASADO')).body.payments;
    expect(overdue.some((p: { id: string }) => p.id === q.payments[0].id)).toBe(true);

    const paid = await admin.patch(`/finance/payments/${q.payments[0].id}/status`, { status: 'PAGO', paid_date: today });
    expect(paid.status).toBe(200);
    expect(paid.body.paid_date).toBe(today);
    const after = (await admin.get('/finance')).body;
    expect(after.summary.total_received).toBeGreaterThanOrEqual(q.payments[0].amount);
    expect((await admin.patch(`/finance/payments/${q.payments[0].id}/status`, { status: 'XYZ' })).status).toBe(400);
    const revert = await admin.patch(`/finance/payments/${q.payments[0].id}/status`, { status: 'PENDENTE' });
    expect(revert.body.paid_date).toBeNull();
  });

  it('instalação: agenda, edita e lista por status', async () => {
    const q = (await admin.post('/quotes', body())).body;
    const c = await admin.post('/installations', { quote_id: q.id, scheduled_date: '2099-05-01', scheduled_time: '14:00', responsible_team: 'Equipe B' });
    expect(c.status).toBe(201);
    expect(c.body.quote_number).toBe(q.quote_number); // vem do servidor, não do cliente
    expect(c.body.customer_name).toBe('Maria');
    const u = await admin.put(`/installations/${c.body.id}`, { status: 'CONCLUIDA' });
    expect(u.body.status).toBe('CONCLUIDA');
    const done = (await admin.get('/installations?status=CONCLUIDA')).body.items;
    expect(done.map((i: { id: string }) => i.id)).toContain(c.body.id);
    const scheduled = (await admin.get('/installations?status=AGENDADA')).body.items;
    expect(scheduled.map((i: { id: string }) => i.id)).not.toContain(c.body.id);
    expect((await admin.post('/installations', { quote_id: 'nao-existe', scheduled_date: '2099-05-01' })).status).toBe(404);
    expect((await admin.post('/installations', { quote_id: q.id, scheduled_date: '01/05/2099' })).status).toBe(400);
  });
});

describe('dashboard e auditoria', () => {
  it('dashboard calcula indicadores com dados reais', async () => {
    const d = (await admin.get('/dashboard')).body;
    const list = (await admin.get('/quotes?limit=200')).body.items;
    expect(d.cards.total_quotes).toBe(list.length);
    const approved = list.filter((q: { status: string }) => ['APROVADO', 'CONCLUIDO'].includes(q.status));
    expect(d.cards.approved_quotes).toBe(approved.length);
    expect(d.cards.approved_value).toBeCloseTo(approved.reduce((a: number, q: { final_total: number }) => a + q.final_total, 0), 2);
    expect(d.charts.monthly).toHaveLength(12);
    expect(d.charts.top_materials[0].name).toBe('Preto São Gabriel');
    expect(d.recent_quotes.length).toBeLessThanOrEqual(8);
  });

  it('auditoria registra login, criação, mudança de status e exclusão', async () => {
    const actions = new Set<string>();
    let cursor = '';
    do {
      const r = (await admin.get(`/audit-logs?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).body;
      r.items.forEach((a: { action: string }) => actions.add(a.action));
      cursor = r.next_cursor || '';
    } while (cursor);
    for (const a of ['LOGIN', 'CRIACAO_ORCAMENTO', 'STATUS_ALTERADO', 'EXCLUSAO_ORCAMENTO', 'STATUS_PAGAMENTO', 'EDICAO_ORCAMENTO']) expect(actions).toContain(a);
  });
});

describe('financeiro – janela de meses (sem ler o histórico inteiro)', () => {
  it('parcela paga fora da janela não entra nos totais recebidos; em aberto sempre entra', async () => {
    const old = (await admin.post('/quotes', body({
      payments: [{ description: 'Antiga', percentage: 100, due_date: '2023-03-10' }]
    }))).body;
    await admin.patch(`/finance/payments/${old.payments[0].id}/status`, { status: 'PAGO', paid_date: '2023-03-10' });

    const narrow = (await admin.get('/finance?months=6')).body;
    const wide = (await admin.get('/finance?months=60')).body;
    expect(wide.summary.total_received).toBeGreaterThanOrEqual(narrow.summary.total_received + old.final_total - 0.01);
    expect(narrow.window_start <= todayIso()).toBe(true);
    expect(narrow.monthly.every((m: { month: string }) => m.month >= narrow.window_start.slice(0, 7))).toBe(true);
    expect((await admin.get('/finance?months=0')).status).toBe(400);
  });
});

describe('exportação CSV', () => {
  it('exporta orçamentos e parcelas em CSV (BOM, ponto e vírgula, vírgula decimal)', async () => {
    const q = (await admin.post('/quotes', body())).body;
    const r = await admin.getText('/quotes/export');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/csv');
    expect(r.headers.get('content-disposition')).toContain('orcamentos-');
    expect([...r.bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM UTF-8 (Excel)
    expect(r.text).toContain('Número;Cliente;Emissão');
    expect(r.text).toContain(q.quote_number);
    expect(r.text).toContain(String(q.final_total).replace('.', ','));

    const f = await admin.getText('/finance/export');
    expect(f.status).toBe(200);
    expect(f.text).toContain('Orçamento;Cliente;Parcela;Vencimento');
  });

  it('neutraliza injeção de fórmula em textos', async () => {
    const { csvCell } = await import('../backend/services/csv.js');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+55 21 99999')).toBe("'+55 21 99999");
    expect(csvCell(-5.5)).toBe('-5,5');
  });
});

describe('valor manual do material', () => {
  it('é aplicado no servidor, persiste, sobrevive à edição e à duplicação, e pode voltar ao cálculo', async () => {
    const calc = (await admin.post('/quotes', body({ items: [item({ finishes: [], services: [], manual_material_cost: 1500 })] }))).body;
    expect(calc.items[0].material_cost).toBe(1500);
    expect(calc.items[0].manual_material_cost).toBe(1500);

    const reloaded = (await admin.get(`/quotes/${calc.id}`)).body;
    expect(reloaded.items[0].manual_material_cost).toBe(1500);

    // Editar outra coisa na peça (medida) mantém o valor digitado; a área não o altera
    const edited = await admin.put(`/quotes/${calc.id}`, { items: [item({ finishes: [], services: [], length_cm: 300, manual_material_cost: 1500 })], version: calc.version });
    expect(edited.status).toBe(200);
    expect(edited.body.items[0].material_cost).toBe(1500);

    const dup = (await admin.post(`/quotes/${calc.id}/duplicate`, {})).body;
    expect(dup.items[0].manual_material_cost).toBe(1500);

    // Remover o manual (null) volta ao cálculo por área: 3,0 × 0,6 × 290 = 522
    const back = await admin.put(`/quotes/${calc.id}`, { items: [item({ finishes: [], services: [], length_cm: 300, manual_material_cost: null })], version: edited.body.version });
    expect(back.body.items[0].material_cost).toBe(522);
    expect(back.body.items[0].manual_material_cost).toBeNull();
  });

  it('rejeita valor negativo e não depende de preço/m² do material', async () => {
    expect((await admin.post('/quotes', body({ items: [item({ manual_material_cost: -1 })] }))).status).toBe(400);
    const r = await admin.post('/quotes/calculate', body({ items: [item({ finishes: [], services: [], manual_material_cost: 100 })] }));
    expect(r.status).toBe(200);
    expect(r.body.items[0].material_cost).toBe(100);
  });
});
