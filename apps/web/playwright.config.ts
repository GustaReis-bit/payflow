import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Na máquina de desenvolvimento, com navegador e editor abertos, 4 workers deixavam a API
  // sem responder em 5 s. O CI usa o padrão do Playwright (metade dos núcleos).
  workers: process.env.CI ? undefined : 2,
  use: { baseURL: 'http://localhost:4173', locale: 'pt-BR' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // A autenticação roda só uma vez, porque a API aceita 10 tentativas por minuto.
    { name: 'celular', use: { ...devices['Pixel 7'] }, testIgnore: 'auth.spec.ts' },
  ],
  webServer: [
    {
      command: 'pnpm --filter @payflow/api start:e2e',
      url: 'http://localhost:3100/health/ready',
      timeout: 90_000,
    },
    {
      command: 'pnpm build && pnpm preview --port 4173 --strictPort',
      env: { VITE_API_URL: 'http://localhost:3100', VITE_DEMO_MODE: 'true' },
      url: 'http://localhost:4173',
    },
  ],
});
