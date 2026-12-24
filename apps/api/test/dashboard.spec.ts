import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { toDate, today } from '../src/common/dates.js';
import { PrismaService } from '../src/database/prisma.service.js';
import type { Role } from '../src/generated/prisma/enums.js';
import { UsersService } from '../src/users/users.service.js';
import { password, resetDatabase, startApp } from './support.js';

const DAY = 86_400_000;
/** Dia em São Paulo, `n` dias a partir de hoje. */
const day = (n: number) => today(new Date(Date.now() + n * DAY));
/** Meio-dia em São Paulo (15h UTC) do dia `n`. */
const noon = (n: number) => new Date(`${day(n)}T15:00:00Z`);

describe('dashboard e exportação', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tokens = {} as Record<Role, string>;
  let ana: string;
  let bruno: string;

  beforeAll(async () => {
    app = await startApp({ throttle: false });
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    for (const role of ['administrator', 'operator', 'viewer'] as Role[]) {
      const data = { name: `Pessoa ${role}`, email: `${role}@example.com`, password };
      const { id } = await app.get(UsersService).create(data, role);
      tokens[role] = await app.get(JwtService).signAsync({ sub: id });
    }
    const customer = (name: string) =>
      prisma.customer.create({ data: { name, email: 'x@example.com', documentEncrypted: 'x' } });
    ({ id: ana } = await customer('=Ana Souza'));
    ({ id: bruno } = await customer('Bruno; Lima'));

    /** Cobrança criada no dia `created`; com `paid`, foi paga por PIX nesse dia. */
    const invoice = async (
      customerId: string,
      cents: number,
      {
        created,
        due,
        paid,
        status,
      }: { created: number; due: number; paid?: number; status?: 'canceled' },
    ) => {
      const { id } = await prisma.invoice.create({
        data: {
          customerId,
          amountCents: cents,
          dueAt: toDate(day(due)),
          createdAt: noon(created),
          status: paid !== undefined ? 'paid' : (status ?? 'pending'),
        },
      });
      if (paid !== undefined) {
        await prisma.payment.create({
          data: {
            invoiceId: id,
            amountCents: cents,
            status: 'approved',
            gatewayOrderId: `ORD-${id}`,
            paidAt: noon(paid),
            createdAt: noon(paid),
          },
        });
      }
    };
    await invoice(ana, 10_000, { created: -10, due: -5, paid: -3 });
    await invoice(ana, 2_550, { created: -2, due: 5, paid: 0 });
    await invoice(bruno, 30_000, { created: -40, due: -30, paid: -40 }); // Fora do período.
    await invoice(bruno, 7_000, { created: -1, due: 10 }); // Em aberto.
    await invoice(bruno, 4_000, { created: -20, due: -2 }); // Vencida.
    await invoice(ana, 900, { created: -1, due: 3, status: 'canceled' });
    // PIX gerado e não pago: entra na conversão.
    const { id: openInvoice } = await prisma.invoice.findFirstOrThrow({
      where: { amountCents: 7_000 },
    });
    await prisma.payment.create({
      data: {
        invoiceId: openInvoice,
        amountCents: 7_000,
        gatewayOrderId: 'ORD-aberto',
        createdAt: noon(-1),
      },
    });
  });

  afterAll(() => app?.close());

  const get = (path: string, role: Role = 'viewer') =>
    request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${tokens[role]}`);

  it('soma o período a partir dos dados gravados', async () => {
    const { body } = await get(`/dashboard?from=${day(-29)}&to=${day(0)}`).expect(200);
    expect(body).toMatchObject({
      received: { count: 2, cents: 12_550 },
      issued: { count: 5, cents: 24_450 },
      open: { count: 1, cents: 7_000 },
      overdue: { count: 1, cents: 4_000 },
      pixConversion: 2 / 3,
      topCustomers: [{ name: '=Ana Souza', cents: 12_550 }],
    });
    expect(body.daily).toHaveLength(30);
    expect(body.daily.at(-1)).toEqual({ day: day(0), cents: 2_550 });
    expect(body.daily.at(-4)).toEqual({ day: day(-3), cents: 10_000 });
  });

  it('filtra por cliente e por período', async () => {
    const { body } = await get(`/dashboard?from=${day(-60)}&to=${day(0)}&customerId=${bruno}`);
    expect(body).toMatchObject({
      received: { count: 1, cents: 30_000 },
      open: { count: 1, cents: 7_000 },
      topCustomers: [{ name: 'Bruno; Lima' }],
    });
    const empty = await get(`/dashboard?from=${day(-100)}&to=${day(-90)}`).expect(200);
    expect(empty.body).toMatchObject({ received: { count: 0, cents: 0 }, pixConversion: null });
  });

  it('recusa períodos inválidos', async () => {
    await get(`/dashboard?from=${day(0)}&to=${day(-1)}`).expect(400);
    await get(`/dashboard?from=${day(-400)}&to=${day(0)}`).expect(400);
    await get('/dashboard').expect(400);
  });

  it('exporta o CSV filtrado, sem dados de contato e sem fórmulas', async () => {
    const { text, headers } = await get('/invoices/export.csv?status=paid', 'operator').expect(200);
    expect(headers['content-type']).toContain('text/csv');
    const lines = text.replace('\uFEFF', '').trim().split('\r\n');
    expect(lines[0]).toBe('Número;Cliente;Situação;Valor (R$);Vencimento;Criada em');
    expect(lines).toHaveLength(4);
    expect(text).toContain("'=Ana Souza;Paga;25,50");
    expect(text).toContain('"Bruno; Lima";Paga;300,00');
    expect(text).not.toContain('example.com');
  });

  it('leitor vê o dashboard, mas não exporta', async () => {
    await get('/invoices/export.csv', 'viewer').expect(403);
  });
});
