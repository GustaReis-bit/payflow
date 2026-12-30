import 'reflect-metadata';
import { Logger, type INestApplication, type LoggerService } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/database/prisma.service.js';
import { FakeMercadoPago } from '../src/demo/fake-mercado-pago.js';
import { resetDatabase, startApp } from './support.js';

describe('cabeçalhos, CORS e logs', () => {
  const mercadoPago = new FakeMercadoPago();
  const lines: string[] = [];
  const capture: LoggerService = Object.fromEntries(
    ['log', 'error', 'warn', 'debug', 'verbose', 'fatal'].map((level) => [
      level,
      (...args: unknown[]) => lines.push(JSON.stringify(args)),
    ]),
  ) as unknown as LoggerService;
  let app: INestApplication;

  beforeAll(async () => {
    Object.assign(process.env, {
      MERCADO_PAGO_API_URL: await mercadoPago.listen(),
      MERCADO_PAGO_ACCESS_TOKEN: 'token-secreto-do-gateway',
      MERCADO_PAGO_WEBHOOK_SECRET: 'segredo-secreto-do-webhook',
    });
    app = await startApp({ throttle: false });
    await resetDatabase(app.get(PrismaService));
    Logger.overrideLogger(capture);
  });

  afterAll(async () => {
    Logger.overrideLogger(false);
    await app?.close();
    mercadoPago.close();
  });

  const http = () => request(app.getHttpServer());

  it('envia os cabeçalhos de segurança do helmet', async () => {
    const { headers } = await http().get('/health/live').expect(200);
    expect(headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'SAMEORIGIN',
      'strict-transport-security': expect.stringContaining('max-age'),
      'content-security-policy': expect.stringContaining("default-src 'self'"),
    });
    expect(headers['x-powered-by']).toBeUndefined();
  });

  it('o CORS libera só a origem da interface', async () => {
    const preflight = (origin: string) =>
      http()
        .options('/auth/login')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST');
    const allowed = await preflight(process.env.WEB_ORIGIN!);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      new URL(process.env.WEB_ORIGIN!).origin,
    );
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    const other = await preflight('https://site-malicioso.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('os logs não guardam senha, token, documento nem segredos', async () => {
    const password = 'senha-que-nao-pode-vazar';
    const register = await http()
      .post('/auth/register')
      .send({ name: 'Rita', email: 'rita@example.com', password })
      .expect(201);
    await http().post('/auth/login').send({ email: 'rita@example.com', password: 'errada-123456' });
    const refresh = String(register.headers['set-cookie']).split(';')[0]!.split('=')[1]!;

    // O admin cria um cliente com documento e gera um PIX recusado pelo gateway.
    const prisma = app.get(PrismaService);
    await prisma.user.update({
      where: { email: 'rita@example.com' },
      data: { role: 'administrator' },
    });
    const token = register.body.accessToken as string;
    const auth = { Authorization: `Bearer ${token}` };
    const customer = await http()
      .post('/customers')
      .set(auth)
      .send({ name: 'Cliente', email: 'c@example.com', document: '529.982.247-25' })
      .expect(201);
    const product = await http()
      .post('/products')
      .set(auth)
      .send({ name: 'Item', priceCents: 1000 })
      .expect(201);
    const invoice = await http()
      .post('/invoices')
      .set(auth)
      .send({
        customerId: customer.body.id,
        dueAt: '2100-01-01',
        items: [{ productId: product.body.id, quantity: 1 }],
      })
      .expect(201);
    mercadoPago.nextCreateError = { status: 400 };
    await http().post(`/invoices/${invoice.body.id}/pix`).set(auth).expect(502);
    await http()
      .post('/webhooks/mercado-pago?data.id=ORD1')
      .set('x-request-id', 'r1')
      .set('x-signature', 'ts=1,v1=00')
      .send({ type: 'order' })
      .expect(401);

    const logs = lines.join('\n');
    expect(lines.length).toBeGreaterThan(0);
    for (const secret of [
      password,
      token,
      refresh,
      '52998224725',
      '529.982.247-25',
      'token-secreto-do-gateway',
      'segredo-secreto-do-webhook',
    ]) {
      expect(logs).not.toContain(secret);
    }
  });
});
