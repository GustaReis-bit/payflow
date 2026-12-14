import base from './jest.config.js';

export default {
  ...base,
  roots: ['<rootDir>/test'],
  globalSetup: './test/global-setup.js',
  maxWorkers: 1, // Os arquivos dividem o mesmo banco de testes.
};
