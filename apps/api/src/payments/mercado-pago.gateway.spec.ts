import { parseEnv } from '../config/env.js';
import { MercadoPagoGateway, toAmount } from './mercado-pago.gateway.js';

it.each([
  [1, '0.01'],
  [10, '0.10'],
  [12_305, '123.05'],
  [5_000_000_000_000, '50000000000.00'],
])('converte %i centavos em %s', (cents, text) => expect(toAmount(cents)).toBe(text));

it('sem token, avisa que o PIX não foi configurado', async () => {
  const env = parseEnv({
    WEB_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://user:segredo@localhost:5433/payflow',
    REDIS_URL: 'redis://localhost:6380',
    JWT_SECRET: 'x'.repeat(32),
    DOCUMENT_ENCRYPTION_KEY: 'ab'.repeat(32),
  });
  await expect(new MercadoPagoGateway(env).getOrder('1')).rejects.toThrow('configurado');
});
