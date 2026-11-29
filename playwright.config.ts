import { defineConfig } from '@playwright/test';

// CHROME_PATH permite usar um Chrome já instalado (útil fora da CI); na CI usamos o Chromium do Playwright.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  workers: 1, // os testes compartilham o mesmo banco descartável
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:5199',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {}
  },
  webServer: {
    command: 'npx tsx scripts/e2e/server.ts',
    url: 'http://127.0.0.1:5199/login',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000
  }
});
