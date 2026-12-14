import { spawnSync } from 'node:child_process';
import prepareTestDatabase from './global-setup.js';

// API real para os testes do Playwright, no banco de testes e longe das portas de desenvolvimento.
prepareTestDatabase();
Object.assign(process.env, {
  API_PORT: '3100',
  WEB_ORIGIN: 'http://localhost:4173',
  ADMIN_NAME: 'Admin de Teste',
  ADMIN_EMAIL: 'admin@example.com',
  ADMIN_PASSWORD: 'senha-de-teste',
});
// Falha se a conta já existir de uma execução anterior, e aí não há nada a fazer.
spawnSync(process.execPath, ['dist/create-admin.js']);
await import('../dist/main.js');
