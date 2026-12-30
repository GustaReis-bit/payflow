import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { PrismaService } from '../src/database/prisma.service.js';
import type { Role } from '../src/generated/prisma/enums.js';
import { UsersService } from '../src/users/users.service.js';
import { password, resetDatabase, startApp } from './support.js';

type Access = 'public' | Role[];
const everyone: Role[] = ['administrator', 'operator', 'viewer'];
const staff: Role[] = ['administrator', 'operator'];
const admin: Role[] = ['administrator'];

/**
 * Quem pode chamar cada rota. Uma rota nova que não estiver aqui faz o teste falhar:
 * é preciso decidir quem a acessa antes de ela entrar no projeto.
 */
const expected: Record<string, Access> = {
  'POST /auth/register': 'public',
  'POST /auth/login': 'public',
  'POST /auth/refresh': 'public',
  'POST /auth/logout': 'public',
  'GET /health/live': 'public',
  'GET /health/ready': 'public',
  'POST /webhooks/mercado-pago': 'public',
  'GET /webhooks/events': admin,
  'GET /users': admin,
  'PATCH /users/:id': admin,
  'GET /customers': everyone,
  'GET /customers/:id': everyone,
  'POST /customers': staff,
  'PATCH /customers/:id': staff,
  'GET /products': everyone,
  'POST /products': staff,
  'PATCH /products/:id': staff,
  'GET /invoices': everyone,
  'GET /invoices/export.csv': staff,
  'GET /invoices/:id': everyone,
  'POST /invoices': staff,
  'POST /invoices/:id/pix': staff,
  'POST /invoices/:id/pix/refresh': staff,
  'POST /invoices/:id/cancel': staff,
  'POST /invoices/:id/pix/simulate-payment': staff,
  'GET /dashboard': everyone,
};

describe('permissões de todas as rotas', () => {
  let app: INestApplication;
  const tokens = {} as Record<Role, string>;

  beforeAll(async () => {
    app = await startApp({ throttle: false });
    await resetDatabase(app.get(PrismaService));
    for (const role of everyone) {
      const data = { name: `Pessoa ${role}`, email: `${role}@example.com`, password };
      const { id } = await app.get(UsersService).create(data, role);
      tokens[role] = await app.get(JwtService).signAsync({ sub: id });
    }
  });

  afterAll(() => app?.close());

  /** Rotas registradas no Express, sem as do Swagger. */
  function registeredRoutes(): string[] {
    type Layer = { route?: { path: string; methods: Record<string, boolean> } };
    const router = app.getHttpAdapter().getInstance().router as { stack: Layer[] };
    return router.stack
      .flatMap(({ route }) =>
        route ? Object.keys(route.methods).map((m) => `${m.toUpperCase()} ${route.path}`) : [],
      )
      .filter((route) => !route.includes('/docs'));
  }

  it('toda rota registrada tem a permissão declarada aqui', () => {
    expect(registeredRoutes().sort()).toEqual(Object.keys(expected).sort());
  });

  const protectedRoutes = Object.entries(expected).filter(([, a]) => a !== 'public') as [
    string,
    Role[],
  ][];

  const call = (route: string, token?: string) => {
    const [method, path] = route.split(' ') as [string, string];
    const url = path.replace(':id', randomUUID());
    const req = request(app.getHttpServer())[method.toLowerCase() as 'get'](url);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it.each(protectedRoutes)('%s recusa quem não entrou', async (route) => {
    await call(route).expect(401);
    await call(route, 'token-falso').expect(401);
  });

  it.each(protectedRoutes)('%s só aceita os papéis previstos', async (route, roles) => {
    for (const role of everyone) {
      const { status } = await call(route, tokens[role]);
      if (roles.includes(role)) expect([role, status]).not.toEqual([role, 403]);
      else expect([role, status]).toEqual([role, 403]);
    }
  });
});
