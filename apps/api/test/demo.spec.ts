import 'reflect-metadata';
import { type INestApplication, type INestApplicationContext, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { toDate, today } from '../src/common/dates.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { UsersService } from '../src/users/users.service.js';
import { WebhookQueue } from '../src/webhooks/webhook-queue.js';
import { WorkerModule } from '../src/webhooks/webhook-worker.js';
import { password, resetDatabase, startApp } from './support.js';

const API_PORT = 3199;

describe('modo demonstração', () => {
  let app: INestApplication;
  let worker: INestApplicationContext;
  let prisma: PrismaService;
  let token: string;
  let invoiceId: string;

  beforeAll(async () => {
    Object.assign(process.env, {
      DEMO_MODE: 'true',
      API_PORT: String(API_PORT),
      MERCADO_PAGO_API_URL: 'http://127.0.0.1:3198',
      MERCADO_PAGO_ACCESS_TOKEN: 'token-da-demonstracao',
      MERCADO_PAGO_WEBHOOK_SECRET: 'segredo-da-demonstracao',
    });
    app = await startApp({ throttle: false });
    await app.listen(API_PORT, '127.0.0.1'); // O aviso simulado chega pela rede, como o real.
    prisma = app.get(PrismaService);
    await app.get(WebhookQueue).clear();
    await resetDatabase(prisma);
    worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
    Logger.overrideLogger(false);

    const data = { name: 'Pessoa', email: 'operator@example.com', password };
    const { id } = await app.get(UsersService).create(data, 'operator');
    token = await app.get(JwtService).signAsync({ sub: id });
    const { id: customerId } = await prisma.customer.create({
      data: { name: 'Ana Souza', email: 'ana@example.com', documentEncrypted: 'ilegivel' },
    });
    ({ id: invoiceId } = await prisma.invoice.create({
      data: { customerId, amountCents: 5_000, dueAt: toDate(today()) },
    }));
  });

  afterAll(async () => {
    await worker?.close();
    await app?.close();
    process.env.DEMO_MODE = 'false';
  });

  const post = (path: string) =>
    request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/${path}`)
      .set('Authorization', `Bearer ${token}`);

  it('paga pelo caminho real: gateway simulado, webhook assinado, fila e consulta', async () => {
    await post('pix/simulate-payment').expect(409); // Ainda sem PIX.
    await post('pix').expect(200);
    await post('pix/simulate-payment').expect(202);

    // O worker marca o aviso como processado logo depois de dar baixa na cobrança.
    const until = Date.now() + 10_000;
    while ((await prisma.webhookEvent.count({ where: { status: 'processed' } })) === 0) {
      if (Date.now() > until) throw new Error('O worker não processou o aviso a tempo');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(await prisma.webhookEvent.findMany()).toMatchObject([{ status: 'processed' }]);
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    expect(invoice.status).toBe('paid');
  });
});

describe('fora do modo demonstração', () => {
  it('a rota de simular pagamento não existe para ninguém', async () => {
    const app = await startApp({ throttle: false });
    await resetDatabase(app.get(PrismaService));
    const { id } = await app
      .get(UsersService)
      .create({ name: 'Admin', email: 'admin@example.com', password }, 'administrator');
    const token = await app.get(JwtService).signAsync({ sub: id });
    await request(app.getHttpServer())
      .post(`/invoices/${crypto.randomUUID()}/pix/simulate-payment`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
    await app.close();
  });
});
