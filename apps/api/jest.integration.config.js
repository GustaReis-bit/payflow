import base from './jest.config.js';

export default {
  ...base,
  roots: ['<rootDir>/test'],
  globalSetup: './test/global-setup.js',
  maxWorkers: 1, // Os arquivos dividem o mesmo banco de testes.
  // Usado com --coverage (pnpm test:coverage). O mínimo é maior onde há dinheiro e acesso.
  coverageProvider: 'v8',
  collectCoverageFrom: ['src/**/*.ts', '!src/generated/**', '!src/**/*.spec.ts'],
  coverageReporters: ['text-summary', 'html'],
  coverageThreshold: {
    global: { lines: 95, branches: 75 },
    './src/auth/': { lines: 95, branches: 75 },
    './src/payments/': { lines: 90, branches: 75 },
    './src/webhooks/': { lines: 95, branches: 70 },
  },
};
