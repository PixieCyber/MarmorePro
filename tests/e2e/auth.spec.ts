import { expect, test } from '@playwright/test';
import { EMAIL, PASSWORD } from './helpers';

test.describe('autenticação', () => {
  test('rotas protegidas redirecionam ao login e o formulário vem vazio (sem credenciais de demonstração)', async ({ page }) => {
    await page.goto('/orcamentos');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('#email')).toHaveValue('');
    await expect(page.locator('#password')).toHaveValue('');
  });

  test('senha errada mostra mensagem genérica; senha certa entra; sair encerra a sessão', async ({ page }) => {
    await page.goto('/login');
    await page.fill('#email', EMAIL);
    await page.fill('#password', 'errada1234');
    await page.click('button[type=submit]');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);

    await page.fill('#password', PASSWORD);
    await page.click('button[type=submit]');
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name: 'Painel' })).toBeVisible();

    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/financeiro');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('recuperação de senha mostra a mesma resposta para e-mail existente ou não', async ({ page }) => {
    for (const email of [EMAIL, 'naoexiste@e2e.test']) {
      await page.goto('/esqueci-senha');
      await page.fill('#fp-email', email);
      await page.click('button[type=submit]');
      await expect(page.getByText('Se o e-mail estiver cadastrado')).toBeVisible();
    }
  });
});
