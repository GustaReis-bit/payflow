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

  it('só liga o modo demonstração fora de produção e com o Mercado Pago simulado', () => {
    const demo = { ...valid, DEMO_MODE: 'true', MERCADO_PAGO_API_URL: 'http://127.0.0.1:3102' };
    expect(parseEnv(demo).DEMO_MODE).toBe(true);
    expect(parseEnv(valid).DEMO_MODE).toBe(false);
    expect(() => parseEnv({ ...demo, NODE_ENV: 'production' })).toThrow('DEMO_MODE');
    expect(() =>
      parseEnv({ ...demo, MERCADO_PAGO_API_URL: 'https://api.mercadopago.com' }),
    ).toThrow('MERCADO_PAGO_API_URL');
  });
});
