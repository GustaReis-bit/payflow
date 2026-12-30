import { spawnSync } from 'node:child_process';
import prepareTestDatabase from './global-setup.js';

// API real para os testes do Playwright, no banco de testes e longe das portas de desenvolvimento.
prepareTestDatabase();
Object.assign(process.env, {
  // A própria API sobe o Mercado Pago simulado nesta porta, como no pnpm dev:demo.
  DEMO_MODE: 'true',
  MERCADO_PAGO_API_URL: 'http://127.0.0.1:3101',
  MERCADO_PAGO_ACCESS_TOKEN: 'token-do-gateway-simulado',
  MERCADO_PAGO_WEBHOOK_SECRET: 'segredo-de-webhook-de-teste',
  API_PORT: '3100',
  AUTH_RATE_LIMIT: '1000',
  WEB_ORIGIN: 'http://localhost:4173',
  ADMIN_NAME: 'Admin de Teste',
  ADMIN_EMAIL: 'admin@example.com',
  ADMIN_PASSWORD: 'senha-de-teste',
});
// Falha se a conta já existir de uma execução anterior, e aí não há nada a fazer.
spawnSync(process.execPath, ['dist/create-admin.js']);
await import('../dist/main.js');
await import('../dist/worker.js');
