import { parseEnv } from './env.js';

const valid = {
  WEB_ORIGIN: 'http://localhost:5173/',
  DATABASE_URL: 'postgresql://user:segredo@localhost:5433/payflow',
  REDIS_URL: 'redis://localhost:6380',
  JWT_SECRET: 'x'.repeat(32),
  DOCUMENT_ENCRYPTION_KEY: 'ab'.repeat(32),
};

describe('parseEnv', () => {
  it('aplica os padrões e normaliza a origem do CORS', () => {
    expect(parseEnv(valid)).toMatchObject({
      NODE_ENV: 'development',
      API_PORT: 3000,
      WEB_ORIGIN: 'http://localhost:5173',
    });
  });

  it('recusa curinga no CORS', () => {
    expect(() => parseEnv({ ...valid, WEB_ORIGIN: '*' })).toThrow('WEB_ORIGIN');
  });

  it('aponta a variável inválida sem revelar o valor', () => {
    const parse = () => parseEnv({ ...valid, DATABASE_URL: 'mysql://user:segredo@localhost/db' });
    expect(parse).toThrow('DATABASE_URL');
    expect(parse).not.toThrow('segredo');
  });
});
