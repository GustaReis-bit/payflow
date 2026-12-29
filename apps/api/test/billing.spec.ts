import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { toDate, today } from '../src/common/dates.js';
import { PrismaService } from '../src/database/prisma.service.js';
import type { Role } from '../src/generated/prisma/enums.js';
import { UsersService } from '../src/users/users.service.js';
import { password, resetDatabase, startApp } from './support.js';

const CPF = '529.982.247-25';

describe('Clientes, produtos e cobranças', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let operator: string;

  beforeAll(async () => {
    app = await startApp({ throttle: false });
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    operator = await tokenFor('operator');
  });

  afterAll(() => app?.close());

  async function tokenFor(role: Role): Promise<string> {
    const data = { name: `Pessoa ${role}`, email: `${role}@example.com`, password };
    const { id } = await app.get(UsersService).create(data, role);
    return app.get(JwtService).signAsync({ sub: id });
  }

  const call = (method: 'get' | 'post' | 'patch', path: string, token = operator) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`);

  async function createCustomer(data: object = {}) {
    const body = { name: 'Ana Souza', email: 'ana@example.com', document: CPF, ...data };
    return (await call('post', '/customers').send(body).expect(201)).body;
  }
  async function createProduct(data: object = {}) {
    const body = { name: 'Consultoria', priceCents: 1999, ...data };
    return (await call('post', '/products').send(body).expect(201)).body;
  }
  async function createInvoice(items?: object[], customerId?: string) {
    const body = {
      customerId: customerId ?? (await createCustomer()).id,
      dueAt: today(),
      items: items ?? [{ productId: (await createProduct()).id, quantity: 1 }],
    };
    return (await call('post', '/invoices').send(body).expect(201)).body;
  }

  describe('clientes', () => {
    it('cifra o documento no banco e nunca o devolve inteiro', async () => {
      const customer = await createCustomer();
      expect(customer.document).toBe('***.***.**7-25');

      const stored = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
      expect(stored.documentEncrypted).not.toContain('52998224725');
      const list = await call('get', '/customers').expect(200);
      expect(list.text).not.toContain('52998224725');
      expect(list.text).not.toContain(stored.documentEncrypted);
      const audit = await prisma.auditLog.findMany({ where: { targetType: 'customer' } });
      expect(JSON.stringify(audit)).not.toMatch(/ana@|529/);
    });

    it('valida os campos e o dígito do documento', async () => {
      const { body } = await call('post', '/customers')
        .send({ name: 'A', email: 'x', document: '529.982.247-26', phone: 'abc' })
        .expect(400);
      expect(Object.keys(body.errors).sort()).toEqual(['document', 'email', 'name', 'phone']);
    });

    it('busca por nome ou e-mail e separa os arquivados', async () => {
      const ana = await createCustomer();
      await createCustomer({ name: 'Bruno Lima', email: 'bruno@loja.example' });
      const names = async (query: string) =>
        (await call('get', `/customers?${query}`).expect(200)).body.items.map(
          (c: { name: string }) => c.name,
        );
      expect(await names('search=SOUZA')).toEqual(['Ana Souza']);
      expect(await names('search=loja')).toEqual(['Bruno Lima']);

      await call('patch', `/customers/${ana.id}`).send({ archived: true }).expect(200);
      expect(await names('')).toEqual(['Bruno Lima']);
      expect(await names('archived=true')).toEqual(['Ana Souza']);
    });

    it('altera só o que foi enviado', async () => {
      const { id } = await createCustomer({ phone: '(31) 99999-0000' });
      const { body } = await call('patch', `/customers/${id}`).send({ name: 'Ana S.' }).expect(200);
      expect(body).toMatchObject({
        name: 'Ana S.',
        phone: '(31) 99999-0000',
        document: '***.***.**7-25',
      });
      await call('patch', `/customers/${id}`).send({}).expect(400);
    });

    it('divide a lista em páginas', async () => {
      await prisma.customer.createMany({
        data: Array.from({ length: 23 }, (_, i) => ({
          name: `Cliente ${String(i).padStart(2, '0')}`,
          email: `c${i}@example.com`,
          documentEncrypted: 'ilegivel',
        })),
      });
      const { body } = await call('get', '/customers?page=2').expect(200);
      expect(body).toMatchObject({ total: 23, page: 2, pageSize: 20 });
      expect(body.items).toHaveLength(3);
      // Documento que não pode ser aberto não derruba a lista.
      expect(body.items[0].document).toBeNull();
      await call('get', '/customers?page=0').expect(400);
    });
  });

  describe('cobranças', () => {
    it('calcula o total pelos preços do banco e ignora valores enviados', async () => {
      const a = await createProduct({ name: 'Plano', priceCents: 1999 });
      const b = await createProduct({ name: 'Taxa', priceCents: 10 });
      const { id } = await createCustomer();
      const { body } = await call('post', '/invoices')
        .send({
          customerId: id,
          dueAt: today(),
          amountCents: 1,
          items: [
            { productId: a.id, quantity: 3, unitPriceCents: 1 },
            { productId: b.id, quantity: 7 },
          ],
        })
        .expect(201);
      expect(body).toMatchObject({ amountCents: 3 * 1999 + 7 * 10, status: 'pending' });
      expect(body.history).toMatchObject([
        { action: 'invoice.created', actorName: 'Pessoa operator' },
      ]);
    });

    it('cobranças criadas ao mesmo tempo recebem números diferentes', async () => {
      const product = await createProduct();
      const invoices = await Promise.all(
        Array.from({ length: 20 }, () => createInvoice([{ productId: product.id, quantity: 1 }])),
      );
      const numbers = invoices.map((invoice) => invoice.number);
      expect(new Set(numbers).size).toBe(20);
    });

    it('soma o maior valor aceito sem perder centavos', async () => {
      const products = await Promise.all(
        Array.from({ length: 50 }, (_, i) =>
          createProduct({ name: `Produto ${i}`, priceCents: 99_999_999 }),
        ),
      );
      const invoice = await createInvoice(
        products.map(({ id }) => ({ productId: id, quantity: 1000 })),
      );
      expect(invoice.amountCents).toBe(4_999_999_950_000);
    });

    it('mantém o nome e o preço antigos quando o produto muda', async () => {
      const product = await createProduct();
      const { id } = await createInvoice([{ productId: product.id, quantity: 2 }]);
      await call('patch', `/products/${product.id}`)
        .send({ name: 'Outro nome', priceCents: 5000 })
        .expect(200);
      const { body } = await call('get', `/invoices/${id}`).expect(200);
      expect(body.amountCents).toBe(3998);
      expect(body.items).toMatchObject([{ name: 'Consultoria', unitPriceCents: 1999 }]);
    });

    it('recusa cliente arquivado, produto inativo e dados inválidos', async () => {
      const customer = await createCustomer();
      const product = await createProduct();
      const attempt = (data: object) =>
        call('post', '/invoices').send({
          customerId: customer.id,
          dueAt: today(),
          items: [{ productId: product.id, quantity: 1 }],
          ...data,
        });
      const yesterday = today(new Date(Date.now() - 24 * 60 * 60 * 1000));
      await attempt({ dueAt: yesterday }).expect(400);
      await attempt({ dueAt: '2026-02-30' }).expect(400);
      await attempt({ items: [] }).expect(400);
      for (const quantity of [0, -1, 1.5, 1001]) {
        await attempt({ items: [{ productId: product.id, quantity }] }).expect(400);
      }
      const repeated = { productId: product.id, quantity: 1 };
      await attempt({ items: [repeated, repeated] }).expect(400);

      await call('patch', `/products/${product.id}`).send({ status: 'inactive' }).expect(200);
      await attempt({}).expect(400);
      await call('patch', `/products/${product.id}`).send({ status: 'active' }).expect(200);
      await call('patch', `/customers/${customer.id}`).send({ archived: true }).expect(200);
      await attempt({}).expect(400);
      expect(await prisma.invoice.count()).toBe(0);
    });

    it('mostra como vencida a pendente com data passada, inclusive no filtro', async () => {
      const { id } = await createInvoice();
      const numbers = async (status: string) =>
        (await call('get', `/invoices?status=${status}`).expect(200)).body.total;
      // Vence hoje: ainda não está vencida.
      expect([await numbers('pending'), await numbers('overdue')]).toEqual([1, 0]);

      await prisma.invoice.update({ where: { id }, data: { dueAt: toDate('2026-01-01') } });
      expect([await numbers('pending'), await numbers('overdue')]).toEqual([0, 1]);
      const { body } = await call('get', `/invoices/${id}`).expect(200);
      expect(body.status).toBe('overdue');
    });

    it('cancela uma vez só, mesmo com pedidos simultâneos', async () => {
      const { id } = await createInvoice();
      const responses = await Promise.all(
        [1, 2, 3].map(() => call('post', `/invoices/${id}/cancel`)),
      );
      expect(responses.map((r) => r.status).sort()).toEqual([200, 409, 409]);
      const { body } = await call('get', `/invoices/${id}`).expect(200);
      expect(body.status).toBe('canceled');
      expect(body.history.map((h: { action: string }) => h.action)).toEqual([
        'invoice.created',
        'invoice.canceled',
      ]);
    });

    it('não cancela cobrança paga', async () => {
      const { id } = await createInvoice();
      await prisma.invoice.update({ where: { id }, data: { status: 'paid' } });
      await call('post', `/invoices/${id}/cancel`).expect(409);
    });

    it('filtra por cliente', async () => {
      const { id } = await createCustomer({ name: 'Bruno' });
      const product = await createProduct();
      await createInvoice([{ productId: product.id, quantity: 1 }]);
      await createInvoice([{ productId: product.id, quantity: 1 }], id);
      const { body } = await call('get', `/invoices?customerId=${id}`).expect(200);
      expect(body.total).toBe(1);
      expect(body.items[0].customer.name).toBe('Bruno');
    });
  });

  it('viewer consulta tudo e não altera nada', async () => {
    const invoice = await createInvoice();
    const customerId = invoice.customer.id;
    const productId = invoice.items[0].productId;
    const viewer = await tokenFor('viewer');
    for (const path of [
      '/customers',
      `/customers/${customerId}`,
      '/products',
      '/invoices',
      `/invoices/${invoice.id}`,
    ]) {
      await call('get', path, viewer).expect(200);
      await request(app.getHttpServer()).get(path).expect(401);
    }
    await call('post', '/customers', viewer).send({}).expect(403);
    await call('patch', `/customers/${customerId}`, viewer).send({ name: 'Xis' }).expect(403);
    await call('post', '/products', viewer).send({}).expect(403);
    await call('patch', `/products/${productId}`, viewer).send({ priceCents: 1 }).expect(403);
    await call('post', '/invoices', viewer).send({}).expect(403);
    await call('post', `/invoices/${invoice.id}/cancel`, viewer).expect(403);
  });

  it('o banco recusa valores impossíveis e a exclusão de cliente com cobrança', async () => {
    const { customer } = await createInvoice();
    await expect(prisma.product.create({ data: { name: 'X', priceCents: 0 } })).rejects.toThrow();
    await expect(prisma.customer.delete({ where: { id: customer.id } })).rejects.toThrow();
  });
});

describe('today', () => {
  it('usa o dia do Brasil, não o de UTC', () => {
    expect(today(new Date('2026-12-15T02:30:00Z'))).toBe('2026-12-14');
    expect(today(new Date('2026-12-15T03:30:00Z'))).toBe('2026-12-15');
  });
});
