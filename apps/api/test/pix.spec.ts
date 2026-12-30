import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { toDate, today } from '../src/common/dates.js';
import { PrismaService } from '../src/database/prisma.service.js';
import type { Role } from '../src/generated/prisma/enums.js';
import { UsersService } from '../src/users/users.service.js';
import { FakeMercadoPago } from '../src/demo/fake-mercado-pago.js';
import { password, resetDatabase, startApp } from './support.js';

describe('PIX', () => {
  const mercadoPago = new FakeMercadoPago();
  let app: INestApplication;
  let prisma: PrismaService;
  let operator: string;
  let invoiceId: string;

  beforeAll(async () => {
    process.env.MERCADO_PAGO_API_URL = await mercadoPago.listen();
    process.env.MERCADO_PAGO_ACCESS_TOKEN = 'token-do-gateway-simulado';
    app = await startApp({ throttle: false });
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    mercadoPago.reset();
    await resetDatabase(prisma);
    operator = await tokenFor('operator');
    const { id: customerId } = await prisma.customer.create({
      data: { name: 'Ana Souza', email: 'ana@example.com', documentEncrypted: 'ilegivel' },
    });
    ({ id: invoiceId } = await prisma.invoice.create({
      data: { customerId, amountCents: 12_305, dueAt: toDate(today()) },
    }));
  });

  afterAll(async () => {
    await app?.close();
    mercadoPago.close();
  });

  async function tokenFor(role: Role): Promise<string> {
    const data = { name: `Pessoa ${role}`, email: `${role}@example.com`, password };
    const { id } = await app.get(UsersService).create(data, role);
    return app.get(JwtService).signAsync({ sub: id });
  }

  const post = (path: string, token = operator) =>
    request(app.getHttpServer())
      .post(`/invoices/${invoiceId}/${path}`)
      .set('Authorization', `Bearer ${token}`);
  const invoiceStatus = async () =>
    (await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } })).status;
  const payments = () => prisma.payment.findMany({ orderBy: { id: 'asc' } });
  const onlyOrder = () => [...mercadoPago.orders.values()][0]!;

  it('gera o PIX com o valor da cobrança e sem dados do cliente', async () => {
    const { body } = await post('pix').expect(200);
    expect(body.pix).toMatchObject({ status: 'pending', qrCode: expect.stringContaining('PIX') });
    expect(body.status).toBe('pending');

    const [payment] = await payments();
    expect(onlyOrder()).toMatchObject({
      external_reference: payment!.id,
      total_amount: '123.05',
    });
    expect(mercadoPago.createBodies.join()).not.toMatch(/Ana|ana@|Souza/);
  });

  it('pedidos simultâneos e repetidos mantêm um PIX só', async () => {
    const responses = await Promise.all([1, 2, 3].map(() => post('pix')));
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    await post('pix').expect(200);
    expect(await payments()).toHaveLength(1);
    expect(mercadoPago.orders.size).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: 'invoice.pix_created' } })).toBe(1);
  });

  it('sem resposta clara do gateway, a nova tentativa reaproveita a mesma order', async () => {
    mercadoPago.nextCreateError = { status: 500, afterCreating: true };
    await post('pix').expect(502);
    await post('pix').expect(200);
    expect(mercadoPago.orders.size).toBe(1);
    expect(new Set(mercadoPago.createKeys).size).toBe(1);
    expect(mercadoPago.createKeys).toHaveLength(2);
  });

  it('depois de uma recusa, a nova tentativa começa do zero', async () => {
    mercadoPago.nextCreateError = { status: 400 };
    await post('pix').expect(502);
    await post('pix').expect(200);
    expect((await payments()).map((p) => p.status)).toEqual(['failed', 'pending']);
  });

  it('bloqueia e cancela o PIX quando não há sinal de que é do sandbox', async () => {
    mercadoPago.ticketUrl = 'https://www.mercadopago.com.br/payments/1/ticket';
    const { body } = await post('pix').expect(502);
    expect(body.message).toContain('credencial');
    expect(onlyOrder().status).toBe('canceled');
    expect(await payments()).toMatchObject([{ status: 'failed', qrCode: null }]);
  });

  it('marca como paga uma vez só, e apenas quando o gateway confirma', async () => {
    await post('pix').expect(200);
    const waiting = await post('pix/refresh').send({ status: 'approved' }).expect(200);
    expect(waiting.body.status).toBe('pending');

    mercadoPago.set(onlyOrder().id, 'processed', 'accredited');
    const results = await Promise.all([1, 2, 3].map(() => post('pix/refresh')));
    expect(results.map((r) => r.body.status)).toEqual(['paid', 'paid', 'paid']);
    expect(results[0]!.body.pix).toMatchObject({ status: 'approved', qrCode: null });
    const paid = await prisma.auditLog.findMany({ where: { action: 'invoice.paid' } });
    expect(paid).toMatchObject([{ actorUserId: null, targetId: invoiceId }]);

    await post('pix').expect(409);
    await post('cancel').expect(409);
  });

  it.each([
    ['valor', { total_amount: '1.00' }],
    ['referência', { external_reference: 'outra' }],
  ])('não aceita pagamento com %s diferente', async (_, change) => {
    await post('pix').expect(200);
    mercadoPago.set(onlyOrder().id, 'processed', 'accredited');
    Object.assign(onlyOrder(), change);
    await post('pix/refresh').expect(502);
    expect(await invoiceStatus()).toBe('pending');
  });

  it('um PIX expirado dá lugar a outro', async () => {
    await post('pix').expect(200);
    mercadoPago.set(onlyOrder().id, 'canceled', 'expired');
    const { body } = await post('pix/refresh').expect(200);
    expect(body).toMatchObject({ status: 'pending', pix: { status: 'expired' } });

    await post('pix').expect(200);
    // Vencido pelo nosso relógio, mas ainda aberto no gateway: é encerrado lá antes.
    await prisma.payment.updateMany({
      where: { status: 'pending' },
      data: { expiresAt: new Date(0) },
    });
    await post('pix').expect(200);
    expect((await payments()).map((p) => p.status)).toEqual(['expired', 'canceled', 'pending']);
    expect([...mercadoPago.orders.values()].map((o) => o.status)).toEqual([
      'canceled',
      'canceled',
      'action_required',
    ]);
  });

  it('cancelar a cobrança cancela o PIX no gateway', async () => {
    await post('pix').expect(200);
    await post('cancel').expect(200);
    expect(onlyOrder().status).toBe('canceled');
    expect(await invoiceStatus()).toBe('canceled');
    await post('pix').expect(409);
  });

  it('ao cancelar uma cobrança que acabou de ser paga, ela fica paga', async () => {
    await post('pix').expect(200);
    mercadoPago.set(onlyOrder().id, 'processed', 'accredited');
    await post('cancel').expect(409);
    expect(await invoiceStatus()).toBe('paid');
  });

  it('gerar e cancelar ao mesmo tempo nunca deixa PIX aberto em cobrança cancelada', async () => {
    for (let round = 0; round < 5; round++) {
      await prisma.payment.deleteMany();
      await prisma.invoice.update({ where: { id: invoiceId }, data: { status: 'pending' } });
      mercadoPago.reset();
      await Promise.all([post('pix'), post('cancel')]);
      if ((await invoiceStatus()) !== 'canceled') continue;
      expect(await prisma.payment.count({ where: { status: 'pending' } })).toBe(0);
      for (const order of mercadoPago.orders.values()) expect(order.status).toBe('canceled');
    }
  });

  it('viewer não gera nem atualiza PIX', async () => {
    const viewer = await tokenFor('viewer');
    await post('pix', viewer).expect(403);
    await post('pix/refresh', viewer).expect(403);
  });
});
