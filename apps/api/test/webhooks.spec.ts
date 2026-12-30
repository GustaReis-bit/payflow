import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger, type INestApplicationContext, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { toDate, today } from '../src/common/dates.js';
import { PrismaService } from '../src/database/prisma.service.js';
import type { Role } from '../src/generated/prisma/enums.js';
import { UsersService } from '../src/users/users.service.js';
import { signatureFor } from '../src/webhooks/signature.js';
import { WebhookQueue } from '../src/webhooks/webhook-queue.js';
import { WorkerModule } from '../src/webhooks/webhook-worker.js';
import { WebhooksService } from '../src/webhooks/webhooks.service.js';
import { FakeMercadoPago } from '../src/demo/fake-mercado-pago.js';
import { password, resetDatabase, startApp } from './support.js';

const secret = 'segredo-de-webhook-de-teste';

describe('webhooks do Mercado Pago', () => {
  const mercadoPago = new FakeMercadoPago();
  let app: INestApplication;
  let worker: INestApplicationContext | null = null;
  let prisma: PrismaService;
  let operator: string;
  let invoiceId: string;

  beforeAll(async () => {
    Object.assign(process.env, {
      MERCADO_PAGO_API_URL: await mercadoPago.listen(),
      MERCADO_PAGO_ACCESS_TOKEN: 'token-do-gateway-simulado',
      MERCADO_PAGO_WEBHOOK_SECRET: secret,
    });
    app = await startApp({ throttle: false });
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await stopWorker();
    mercadoPago.reset();
    await app.get(WebhookQueue).clear();
    await resetDatabase(prisma);
    operator = await tokenFor('operator');
    const { id: customerId } = await prisma.customer.create({
      data: { name: 'Ana Souza', email: 'ana@example.com', documentEncrypted: 'ilegivel' },
    });
    ({ id: invoiceId } = await prisma.invoice.create({
      data: { customerId, amountCents: 5_000, dueAt: toDate(today()) },
    }));
    await startWorker();
  });

  afterAll(async () => {
    await stopWorker();
    await app?.close();
    mercadoPago.close();
  });

  async function startWorker() {
    worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
    Logger.overrideLogger(false);
  }
  async function stopWorker() {
    await worker?.close();
    worker = null;
  }

  async function tokenFor(role: Role): Promise<string> {
    const data = { name: `Pessoa ${role}`, email: `${role}@example.com`, password };
    const { id } = await app.get(UsersService).create(data, role);
    return app.get(JwtService).signAsync({ sub: id });
  }

  /** Gera o PIX pela API e devolve o id da order no gateway simulado. */
  async function openPix(): Promise<string> {
    await request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/pix`)
      .set('Authorization', `Bearer ${operator}`)
      .expect(200);
    return [...mercadoPago.orders.keys()][0]!;
  }

  function notify(dataId: string, { requestId = randomUUID(), type = 'order', sign = true } = {}) {
    const ts = String(Date.now());
    return request(app.getHttpServer())
      .post(`/webhooks/mercado-pago?data.id=${dataId}&type=${type}`)
      .set('x-request-id', requestId)
      .set('x-signature', sign ? signatureFor({ dataId, requestId, ts }, secret) : 'ts=1,v1=00')
      .send({ type, action: `${type}.processed`, live_mode: false, data: { id: dataId } });
  }

  /** Espera o worker deixar todos os eventos fora de "received". */
  async function settled(timeoutMs = 10_000) {
    const until = Date.now() + timeoutMs;
    while (await prisma.webhookEvent.count({ where: { status: 'received' } })) {
      if (Date.now() > until) throw new Error('O worker não processou a tempo');
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return prisma.webhookEvent.findMany({ orderBy: { id: 'asc' } });
  }

  const invoiceStatus = async () =>
    (await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } })).status;
  const paidAudits = () => prisma.auditLog.count({ where: { action: 'invoice.paid' } });

  it('confirma o pagamento consultando o gateway', async () => {
    const orderId = await openPix();
    mercadoPago.set(orderId, 'processed', 'accredited');
    await notify(orderId).expect(200, { received: true });

    expect(await settled()).toMatchObject([{ status: 'processed', attempts: 1, lastError: null }]);
    expect(await invoiceStatus()).toBe('paid');
    expect(await paidAudits()).toBe(1);
  });

  it.each([
    ['sem assinatura válida', (id: string) => notify(id, { sign: false })],
    [
      'com a assinatura de outra order',
      (id: string) => {
        const requestId = randomUUID();
        const header = signatureFor({ dataId: 'ORDOUTRA', requestId, ts: '1' }, secret);
        return notify(id, { requestId }).set('x-signature', header);
      },
    ],
  ])('recusa e não guarda nada %s', async (_, send) => {
    const orderId = await openPix();
    mercadoPago.set(orderId, 'processed', 'accredited');
    await send(orderId).expect(401);
    expect(await prisma.webhookEvent.count()).toBe(0);
    expect(await invoiceStatus()).toBe('pending');
  });

  it('a mesma entrega repetida vira um evento só', async () => {
    const orderId = await openPix();
    mercadoPago.set(orderId, 'processed', 'accredited');
    const requestId = randomUUID();
    const responses = await Promise.all([1, 2, 3].map(() => notify(orderId, { requestId })));
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await settled()).toHaveLength(1);
    expect(await paidAudits()).toBe(1);
  });

  it('avisos diferentes, atrasados ou fora de ordem não duplicam o efeito', async () => {
    const orderId = await openPix();
    await notify(orderId).expect(200); // Chega antes do pagamento: nada muda.
    expect(await settled()).toMatchObject([{ status: 'processed' }]);
    expect(await invoiceStatus()).toBe('pending');

    mercadoPago.set(orderId, 'processed', 'accredited');
    await Promise.all([notify(orderId), notify(orderId), notify(orderId)]);
    await settled();
    // Um aviso velho de "aguardando" chega depois: o gateway diz que está pago e nada muda.
    mercadoPago.set(orderId, 'processed', 'accredited');
    await notify(orderId).expect(200);
    expect((await settled()).every((event) => event.status === 'processed')).toBe(true);
    expect(await invoiceStatus()).toBe('paid');
    expect(await paidAudits()).toBe(1);
  });

  it.each(['processed', 'action_required'])(
    'aviso, atualização da tela e cancelamento juntos terminam num estado coerente (order %s)',
    async (orderStatus) => {
      const orderId = await openPix();
      if (orderStatus === 'processed') mercadoPago.set(orderId, 'processed', 'accredited');
      const post = (path: string) =>
        request(app.getHttpServer())
          .post(`/invoices/${invoiceId}/${path}`)
          .set('Authorization', `Bearer ${operator}`);
      await Promise.all([notify(orderId), post('pix/refresh'), post('cancel'), notify(orderId)]);
      await settled();

      const status = await invoiceStatus();
      const payments = await prisma.payment.findMany({ where: { invoiceId } });
      // Pago: o PIX foi aprovado uma vez só. Cancelado: nenhum PIX aprovado nem aberto.
      if (orderStatus === 'processed') {
        expect(status).toBe('paid');
        expect(payments.map((p) => p.status)).toEqual(['approved']);
        expect(await paidAudits()).toBe(1);
      } else {
        expect(status).toBe('canceled');
        expect(payments.map((p) => p.status)).toEqual(['canceled']);
        expect(await paidAudits()).toBe(0);
      }
    },
  );

  it('tenta de novo quando o gateway falha e para quando ele recusa', async () => {
    const orderId = await openPix();
    mercadoPago.set(orderId, 'processed', 'accredited');
    mercadoPago.getErrors = [503];
    await notify(orderId).expect(200);
    expect(await settled()).toMatchObject([{ status: 'processed', attempts: 2 }]);

    await notify('ORDINEXISTENTE').expect(200); // O gateway responde 404.
    const [, failed] = await settled();
    expect(failed).toMatchObject({ status: 'failed', attempts: 1 });
    expect(failed!.lastError).toContain('recusou');
  });

  it('guarda como ignorado o que não é aviso de order', async () => {
    await notify('123', { type: 'payment' }).expect(200);
    expect(await prisma.webhookEvent.findMany()).toMatchObject([{ status: 'ignored' }]);
  });

  it('com o worker parado, o evento espera e é processado quando ele volta', async () => {
    const orderId = await openPix();
    mercadoPago.set(orderId, 'processed', 'accredited');
    await stopWorker();
    await notify(orderId).expect(200);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await prisma.webhookEvent.findMany()).toMatchObject([{ status: 'received' }]);
    expect(await invoiceStatus()).toBe('pending');

    await startWorker();
    expect(await settled()).toMatchObject([{ status: 'processed' }]);
    expect(await invoiceStatus()).toBe('paid');
  });

  it('a reconciliação confirma PIX pagos mesmo sem webhook', async () => {
    const orderId = await openPix();
    mercadoPago.set(orderId, 'processed', 'accredited');
    await app.get(WebhooksService).reconcile();
    expect(await invoiceStatus()).toBe('paid');
  });

  it('sem a chave secreta configurada, recusa tudo', async () => {
    process.env.MERCADO_PAGO_WEBHOOK_SECRET = '';
    const other = await startApp({ throttle: false });
    try {
      await request(other.getHttpServer())
        .post('/webhooks/mercado-pago?data.id=ORD1')
        .send({ type: 'order' })
        .expect(503);
    } finally {
      await other.close();
      process.env.MERCADO_PAGO_WEBHOOK_SECRET = secret;
    }
  });

  it('só administrator vê a lista de eventos', async () => {
    await notify('123', { type: 'payment' }).expect(200);
    const admin = await tokenFor('administrator');
    const { body } = await request(app.getHttpServer())
      .get('/webhooks/events?status=ignored')
      .set('Authorization', `Bearer ${admin}`)
      .expect(200);
    expect(body).toMatchObject({ total: 1, items: [{ topic: 'payment', resourceId: '123' }] });
    await request(app.getHttpServer())
      .get('/webhooks/events')
      .set('Authorization', `Bearer ${operator}`)
      .expect(403);
  });
});
