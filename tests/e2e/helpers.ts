import { expect, type Page } from '@playwright/test';

export const EMAIL = 'dono@e2e.test';
export const PASSWORD = 'Senha1234x';

export async function login(page: Page) {
  await page.goto('/login');
  await page.fill('#email', EMAIL);
  await page.fill('#password', PASSWORD);
  await page.click('button[type=submit]');
  await expect(page).toHaveURL('/');
}
