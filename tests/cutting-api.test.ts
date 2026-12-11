import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type ApiClient, type TestApp } from './helpers/testApp.js';
import { optimize } from '../src/cutting/optimizer.js';

let app: TestApp;
let admin: ApiClient, vend: ApiClient, otherAdmin: ApiClient, anon: ApiClient;
let customerId: string, materialId: string;

const plano = {
  config: { sheet_width_cm: 300, sheet_height_cm: 180, kerf_mm: 4, trim_mm: 10, algorithm: 'auto' },
  pieces: [{ id: 'p1', label: 'Bancada', width: 2500, height: 600, qty: 2, rotate: true }],
  sheet_count: 1,
  utilization: 0.55
};
const sobra = { label: 'Sobra da cozinha', width_mm: 1200, height_mm: 800, qty: 2, grain: 'horizontal' };

async function novoOrcamento(api: ApiClient = admin, cust = customerId, mat = materialId): Promise<{ id: string; quote_number: string }> {
  const r = await api.post('/quotes', {
    customer_id: cust,
    items: [{ material_id: mat, description: 'Bancada da cozinha', quantity: 2, length_cm: 250, width_cm: 60 }]
  });
  expect(r.status).toBe(201);
  return r.body;
}

beforeAll(async () => {
  app = await startTestApp();
  await app.seedCompany('coA');
  await app.seedCompany('coB');
  await app.seedUser('coA', 'ADMIN', 'admin@a.com');
  await app.seedUser('coA', 'VENDEDOR', 'vend@a.com');
  await app.seedUser('coB', 'ADMIN', 'admin@b.com');
  [admin, vend, otherAdmin, anon] = [app.client(), app.client(), app.client(), app.client()];
  await admin.login('admin@a.com', 'Senha1234');
  await vend.login('vend@a.com', 'Senha1234');
  await otherAdmin.login('admin@b.com', 'Senha1234');
  customerId = (await admin.post('/customers', { name: 'Maria Teste', phone: '(21) 98888-7777' })).body.id;
  materialId = (await admin.post('/materials', { name: 'Granito Cinza', price_per_m2: 400 })).body.id;
});
afterAll(() => app.close());

describe('plano de corte salvo no orçamento', () => {
  it('começa sem plano, salva, lê, atualiza e exclui', async () => {
    const q = await novoOrcamento();
    expect((await admin.get(`/quotes/${q.id}/cutting-plan`)).body ?? null).toBeNull();

    const salvo = await admin.put(`/quotes/${q.id}/cutting-plan`, plano);
    expect(salvo.status).toBe(200);
    expect(salvo.body).toMatchObject({ quote_id: q.id, quote_number: q.quote_number, sheet_count: 1 });
    expect(salvo.body).not.toHaveProperty('PK');

    const lido = await admin.get(`/quotes/${q.id}/cutting-plan`);
    expect(lido.body).toMatchObject({ pieces: [{ label: 'Bancada', qty: 2 }] });
    expect((await admin.get('/cutting-plans')).body.items.some((p: { quote_id: string }) => p.quote_id === q.id)).toBe(true);

    const alterado = await admin.put(`/quotes/${q.id}/cutting-plan`, { ...plano, sheet_count: 2 });
    expect(alterado.body.created_at).toBe(salvo.body.created_at);

    expect((await admin.del(`/quotes/${q.id}/cutting-plan`)).status).toBe(200);
    expect((await admin.get(`/quotes/${q.id}/cutting-plan`)).body ?? null).toBeNull();
  });

  it('guarda sobras, veio, acabamento, recortes e ajuste manual', async () => {
    const q = await novoOrcamento();
    const completo = {
      config: {
        ...plano.config,
        grain: 'vertical',
        extra_sheets: [{ id: 's1', label: 'Sobra da cozinha', width_mm: 1200, height_mm: 800, qty: 1, grain: 'horizontal', stock_id: 'sob_1' }],
        stock_deducted: true,
        manual_layout: { 'p1#1': { sheet: 1, x: 10, y: 10, rotated: false } }
      },
      pieces: [{ ...plano.pieces[0], edges: ['top', 'left'], cutouts: [{ kind: 'cuba', qty: 1 }] }],
      sheet_count: 1,
      utilization: 0.4
    };
    expect((await admin.put(`/quotes/${q.id}/cutting-plan`, completo)).status).toBe(200);
    const lido = (await admin.get(`/quotes/${q.id}/cutting-plan`)).body;
    expect(lido.config.grain).toBe('vertical');
    expect(lido.config.extra_sheets[0].stock_id).toBe('sob_1');
    expect(lido.config.manual_layout['p1#1']).toMatchObject({ x: 10, rotated: false });
    expect(lido.pieces[0]).toMatchObject({ edges: ['top', 'left'], cutouts: [{ kind: 'cuba', qty: 1 }] });
    const ruim = await admin.put(`/quotes/${q.id}/cutting-plan`, { ...completo, pieces: [{ ...completo.pieces[0], edges: ['meio'] }] });
    expect(ruim.status).toBe(400);
  });

  it('rejeita dados inválidos e orçamento inexistente', async () => {
    const q = await novoOrcamento();
    expect((await admin.put(`/quotes/${q.id}/cutting-plan`, { ...plano, pieces: [{ ...plano.pieces[0], qty: 0 }] })).status).toBe(400);
    expect((await admin.put('/quotes/nao-existe/cutting-plan', plano)).status).toBe(404);
  });

  it('o plano some junto com o orçamento excluído', async () => {
    const q = await novoOrcamento();
    await admin.put(`/quotes/${q.id}/cutting-plan`, plano);
    await admin.del(`/quotes/${q.id}`);
    const lista = (await admin.get('/cutting-plans')).body.items as { quote_id: string }[];
    expect(lista.some((p) => p.quote_id === q.id)).toBe(false);
  });
});

describe('estoque de sobras', () => {
  it('cria, lista, edita e exclui', async () => {
    const criada = await admin.post('/offcuts', sobra);
    expect(criada.status).toBe(201);
    const { id } = criada.body;
    expect((await admin.get('/offcuts')).body.items.some((o: { id: string }) => o.id === id)).toBe(true);
    expect((await admin.put(`/offcuts/${id}`, { qty: 5 })).body).toMatchObject({ qty: 5, label: 'Sobra da cozinha' });
    expect((await admin.del(`/offcuts/${id}`)).status).toBe(200);
    expect((await admin.get('/offcuts')).body.items.some((o: { id: string }) => o.id === id)).toBe(false);
  });

  it('rejeita dados inválidos', async () => {
    expect((await admin.post('/offcuts', { ...sobra, width_mm: 0 })).status).toBe(400);
    expect((await admin.post('/offcuts', { ...sobra, label: '' })).status).toBe(400);
    expect((await admin.post('/offcuts', { ...sobra, grain: 'diagonal' })).status).toBe(400);
  });

  it('dá baixa sem deixar a quantidade negativa; sobra inexistente dá 404', async () => {
    const { id } = (await admin.post('/offcuts', sobra)).body;
    expect((await admin.post('/offcuts/consume', { items: [{ id, qty: 1 }] })).body[0].qty).toBe(1);
    expect((await admin.post('/offcuts/consume', { items: [{ id, qty: 9 }] })).body[0].qty).toBe(0);
    expect((await admin.post('/offcuts/consume', { items: [{ id: 'nao-existe', qty: 1 }] })).status).toBe(404);
  });
});

describe('segurança: login e isolamento entre empresas', () => {
  it('sem login nenhuma rota de corte responde', async () => {
    for (const [m, p] of [['GET', '/offcuts'], ['POST', '/offcuts'], ['GET', '/cutting-plans'], ['GET', '/quotes/x/cutting-plan'], ['PUT', '/quotes/x/cutting-plan']] as const) {
      expect((await anon.request(m, p, m === 'GET' ? undefined : {})).status).toBe(401);
    }
  });

  it('outra empresa não vê nem altera planos e sobras', async () => {
    const q = await novoOrcamento();
    await admin.put(`/quotes/${q.id}/cutting-plan`, plano);
    const { id } = (await admin.post('/offcuts', sobra)).body;

    expect((await otherAdmin.get(`/quotes/${q.id}/cutting-plan`)).status).toBe(404);
    expect((await otherAdmin.put(`/quotes/${q.id}/cutting-plan`, plano)).status).toBe(404);
    expect((await otherAdmin.get('/cutting-plans')).body.items).toHaveLength(0);
    expect((await otherAdmin.get('/offcuts')).body.items).toHaveLength(0);
    expect((await otherAdmin.put(`/offcuts/${id}`, { qty: 99 })).status).toBe(404);
    expect((await otherAdmin.del(`/offcuts/${id}`)).status).toBe(404);
    expect((await otherAdmin.post('/offcuts/consume', { items: [{ id, qty: 1 }] })).status).toBe(404);
    // nada mudou para a empresa dona
    expect((await admin.get('/offcuts')).body.items.find((o: { id: string }) => o.id === id).qty).toBe(2);
  });

  it('VENDEDOR pode montar o plano (faz parte de orçamentar)', async () => {
    const q = await novoOrcamento(vend);
    expect((await vend.put(`/quotes/${q.id}/cutting-plan`, plano)).status).toBe(200);
    expect((await vend.get('/offcuts')).status).toBe(200);
  });
});

describe('ligação do plano com o estoque', () => {
  it('a chapa de sobra usada informa de qual sobra veio', () => {
    const r = optimize({
      sheet: { width: 3000, height: 1800 },
      extraSheets: [{ id: 'extra-1', stockId: 'sob_1', label: 'Sobra', width: 1200, height: 800, qty: 1, grain: 'horizontal' }],
      pieces: [{ id: 'a', label: 'a', width: 1000, height: 600, qty: 1, rotate: true }]
    });
    expect(r.sheets[0]).toMatchObject({ fromStock: true, sourceId: 'extra-1' });
  });
});
