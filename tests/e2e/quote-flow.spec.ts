import { expect, test } from '@playwright/test';
import { login } from './helpers';

const ORIGIN = 'http://127.0.0.1:5199';

test.describe.configure({ mode: 'serial' });

test('fluxo completo: cadastros → orçamento com plano 3x → editar → exportar → baixa → painel', async ({ page }) => {
  await login(page);

  // Cadastros básicos pela API (a UI de cada cadastro tem cobertura própria; aqui o foco é o orçamento).
  const post = (url: string, data: object) => page.request.post(`/api${url}`, { data, headers: { Origin: ORIGIN } });
  expect((await post('/customers', { name: 'Cliente E2E', phone: '21999990000' })).status()).toBe(201);
  expect((await post('/materials', { name: 'Granito E2E', price_per_m2: 400, type: 'GRANITO' })).status()).toBe(201);

  // Novo orçamento: o sistema não escolhe cliente sozinho.
  await page.goto('/orcamentos/novo');
  const customer = page.locator('select').first();
  await expect(customer).toHaveValue('');
  await customer.selectOption({ label: 'Cliente E2E - 21999990000' });
  await page.getByLabel('Personalizar').check();
  await page.getByRole('button', { name: '3x' }).click();
  await page.getByRole('button', { name: 'Salvar e Gerar Proposta' }).click();

  // Tela do orçamento com plano e histórico
  await expect(page).toHaveURL(/\/orcamentos\/q-[a-z0-9]+$/);
  await expect(page.getByText('ORC-', { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plano de pagamento' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Histórico' })).toBeVisible();

  // Editar e salvar de novo
  await page.getByRole('button', { name: 'Editar' }).click();
  await page.getByRole('button', { name: /Salvar Altera/ }).click();
  await expect(page).toHaveURL(/\/orcamentos\/q-[a-z0-9]+$/);

  // Lista + exportação CSV
  await page.goto('/orcamentos');
  await expect(page.getByText('Cliente E2E').first()).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^orcamentos-\d{4}-\d{2}-\d{2}\.csv$/);

  // Financeiro: dar baixa na primeira parcela
  await page.goto('/financeiro');
  await page.getByRole('button', { name: /Dar Baixa/ }).first().click();
  await expect(page.getByText('Pago (').first()).toBeVisible();

  // Painel com o gráfico mensal e alternativa em tabela
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Evolução mensal' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Gráfico de linhas/ })).toBeVisible();
  await page.getByRole('button', { name: 'Ver como tabela' }).click();
  await expect(page.getByRole('table', { name: /Evolução mensal/ })).toBeVisible();
});

test('valor do material digitado à mão: aplica, salva e reaparece ao reabrir', async ({ page }) => {
  await login(page);
  await page.goto('/orcamentos/novo');
  await page.locator('select').first().selectOption({ label: 'Cliente E2E - 21999990000' });

  const manual = page.getByLabel('Digitar o valor do material manualmente');
  await expect(manual).not.toBeChecked();
  await manual.check();
  const valor = page.getByLabel('Valor manual do material da peça 1');
  await valor.fill('1234.5');
  await expect(valor).toHaveValue('1234.5');
  // O painel de custos usa o valor digitado (sem a calculadora de área × m²)
  await expect(page.getByText('R$ 1.234,50').first()).toBeVisible();

  await page.getByRole('button', { name: 'Salvar e Gerar Proposta' }).click();
  await expect(page).toHaveURL(/\/orcamentos\/q-[a-z0-9]+$/);

  await page.getByRole('button', { name: 'Editar' }).click();
  await expect(page.getByLabel('Digitar o valor do material manualmente')).toBeChecked();
  await expect(page.getByLabel('Valor manual do material da peça 1')).toHaveValue('1234.5');

  // Voltar ao cálculo automático
  await page.getByLabel('Digitar o valor do material manualmente').uncheck();
  await expect(page.getByText(/Calculado: área total/)).toBeVisible();
});

test('layout móvel (390px) sem rolagem horizontal nas telas principais', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await login(page);
  for (const path of ['/', '/orcamentos', '/orcamentos/novo', '/clientes', '/materiais', '/financeiro', '/instalacoes', '/configuracoes', '/usuarios', '/auditoria']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, `${path} estourou a largura`).toBeLessThanOrEqual(392);
  }
});
