import 'reflect-metadata';
import { Logger, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import type { Role } from '../src/generated/prisma/enums.js';
import { setupApp } from '../src/setup-app.js';
import { UsersService } from '../src/users/users.service.js';

const password = 'senha-de-teste';

async function startApp({ throttle }: { throttle: boolean }): Promise<INestApplication> {
  Logger.overrideLogger(false);
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (!throttle) builder.overrideGuard(ThrottlerGuard).useValue({ canActivate: () => true });
  const app = (await builder.compile()).createNestApplication();
  setupApp(app);
  return app.init();
}

describe('Autenticação e papéis', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await startApp({ throttle: false });
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    const [db] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    if (db?.name !== 'payflow_test') throw new Error('Recusado: este não é o banco de testes');
    await prisma.user.deleteMany();
  });

  afterAll(() => app?.close());

  const http = () => request(app.getHttpServer());
  const cookieOf = (response: request.Response) =>
    response.headers['set-cookie']![0]!.split(';')[0]!;
  const login = (email: string) => http().post('/auth/login').send({ email, password });
  const refresh = (cookie: string) => http().post('/auth/refresh').set('Cookie', cookie);

  async function createAndLogin(role: Role, email = `${role}@example.com`) {
    const user = await app.get(UsersService).create({ name: role, email, password }, role);
    const response = await login(email).expect(200);
    const auth = `Bearer ${response.body.accessToken}`;
    return { id: user.id, auth, cookie: cookieOf(response) };
  }

  describe('cadastro', () => {
    it('cria sempre como viewer, mesmo se o corpo pedir outro papel', async () => {
      const response = await http()
        .post('/auth/register')
        .send({ name: 'Ana', email: ' ANA@Example.com ', password, role: 'administrator' })
        .expect(201);
      expect(response.body.user).toMatchObject({ email: 'ana@example.com', role: 'viewer' });
      expect(response.text).not.toMatch(/hash|argon2/i);
      const cookie = response.headers['set-cookie']![0];
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Strict/);
      expect(cookie).toMatch(/Path=\/auth/);
    });

    it('recusa e-mail repetido, inclusive em cadastros simultâneos', async () => {
      const body = { name: 'Ana', email: 'ana@example.com', password };
      const responses = await Promise.all(
        [1, 2].map(() => http().post('/auth/register').send(body)),
      );
      expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    });

    it('explica cada campo inválido', async () => {
      const { body } = await http()
        .post('/auth/register')
        .send({ name: '', email: 'ana', password: 'curta' })
        .expect(400);
      expect(body.errors).toEqual({
        name: 'Informe o nome',
        email: 'Informe um e-mail válido',
        password: 'Use pelo menos 10 caracteres',
      });
    });
  });

  describe('login', () => {
    it('dá a mesma resposta para senha errada, e-mail inexistente e conta desativada', async () => {
      const { id } = await createAndLogin('viewer');
      const wrong = await http()
        .post('/auth/login')
        .send({ email: 'viewer@example.com', password: 'outra-senha' })
        .expect(401);
      const missing = await login('ninguem@example.com').expect(401);
      await prisma.user.update({ where: { id }, data: { status: 'inactive' } });
      const inactive = await login('viewer@example.com').expect(401);
      expect(missing.body).toEqual(wrong.body);
      expect(inactive.body).toEqual(wrong.body);
    });
  });

  describe('refresh token', () => {
    it('troca o token a cada uso e guarda só o hash', async () => {
      const { cookie } = await createAndLogin('viewer');
      const renewed = cookieOf(await refresh(cookie).expect(200));
      expect(renewed).not.toBe(cookie);
      await refresh(renewed).expect(200);

      const stored = await prisma.refreshToken.findMany();
      expect(stored).toHaveLength(3);
      const raw = cookie.split('=')[1]!;
      expect(stored.some((t) => t.tokenHash === raw)).toBe(false);
      // A renovação não estende o prazo definido no login.
      expect(new Set(stored.map((t) => t.expiresAt.getTime())).size).toBe(1);
    });

    it('encerra a sessão inteira quando um token antigo reaparece', async () => {
      const { cookie } = await createAndLogin('viewer');
      const other = cookieOf(await login('viewer@example.com'));
      const renewed = cookieOf(await refresh(cookie).expect(200));
      await refresh(cookie).expect(401);
      await refresh(renewed).expect(401);
      await refresh(other).expect(200); // A sessão de outro aparelho continua.
    });

    it('só deixa uma de várias renovações simultâneas passar', async () => {
      const { cookie } = await createAndLogin('viewer');
      const responses = await Promise.all([1, 2, 3, 4].map(() => refresh(cookie)));
      expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
      expect(responses.filter((r) => r.status === 401)).toHaveLength(3);
    });

    it('recusa token ausente, vencido ou de uma sessão encerrada', async () => {
      await http().post('/auth/refresh').expect(401);

      const expired = await createAndLogin('viewer');
      await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      await refresh(expired.cookie).expect(401);

      const cookie = cookieOf(await login('viewer@example.com'));
      await http().post('/auth/logout').set('Cookie', cookie).expect(204);
      await refresh(cookie).expect(401);
    });
  });

  describe('permissões', () => {
    it('exige um token de acesso válido', async () => {
      const { id } = await createAndLogin('administrator');
      const jwt = app.get(JwtService);
      const expired = await jwt.signAsync({ sub: id }, { expiresIn: -1 });
      const forged = await jwt.signAsync({ sub: id }, { secret: 'y'.repeat(32) });
      await http().get('/users').expect(401);
      for (const token of ['lixo', expired, forged]) {
        await http().get('/users').set('Authorization', `Bearer ${token}`).expect(401);
      }
    });

    it.each<[Role, number]>([
      ['administrator', 200],
      ['operator', 403],
      ['viewer', 403],
    ])('%s recebe %i ao listar usuários', async (role, status) => {
      const { auth } = await createAndLogin(role);
      const { text } = await http().get('/users').set('Authorization', auth).expect(status);
      expect(text).not.toMatch(/hash|argon2/i);
    });

    it('não deixa um viewer aumentar o próprio papel', async () => {
      const { id, auth } = await createAndLogin('viewer');
      await http()
        .patch(`/users/${id}`)
        .set('Authorization', auth)
        .send({ role: 'administrator' })
        .expect(403);
    });

    it('aplica papel novo e desativação na hora, sem esperar o token vencer', async () => {
      const admin = await createAndLogin('administrator');
      const user = await createAndLogin('viewer');
      const patch = (data: object) =>
        http().patch(`/users/${user.id}`).set('Authorization', admin.auth).send(data).expect(200);

      await patch({ role: 'administrator' });
      await http().get('/users').set('Authorization', user.auth).expect(200);
      await patch({ status: 'inactive' });
      await http().get('/users').set('Authorization', user.auth).expect(401);
      await patch({ status: 'active' });
      await refresh(user.cookie).expect(401); // Reativar não devolve as sessões antigas.
    });

    it('valida o identificador e o corpo da alteração', async () => {
      const { id, auth } = await createAndLogin('administrator');
      const patch = (path: string, data: object) =>
        http().patch(`/users/${path}`).set('Authorization', auth).send(data);
      await patch('abc', { role: 'viewer' }).expect(400);
      await patch(id, {}).expect(400);
      await patch(id, { role: 'root' }).expect(400);
      await patch('00000000-0000-4000-8000-000000000000', { role: 'viewer' }).expect(404);
    });

    it('nunca fica sem administrator, mesmo com dois se rebaixando ao mesmo tempo', async () => {
      const a = await createAndLogin('administrator', 'a@example.com');
      const b = await createAndLogin('administrator', 'b@example.com');
      const responses = await Promise.all(
        [a, b].map(({ id, auth }) =>
          http().patch(`/users/${id}`).set('Authorization', auth).send({ role: 'viewer' }),
        ),
      );
      // O segundo recebe 409 (último administrator) ou 403 (já perdeu o papel), conforme a ordem.
      expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
      expect(await prisma.user.count({ where: { role: 'administrator' } })).toBe(1);
    });
  });
});

describe('Limite de tentativas', () => {
  it('bloqueia a 11ª tentativa de login em um minuto', async () => {
    const app = await startApp({ throttle: true });
    try {
      const attempt = () =>
        request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: 'ninguem@example.com', password });
      for (let i = 0; i < 10; i++) await attempt().expect(401);
      const { body } = await attempt().expect(429);
      expect(body.message).toContain('Muitas tentativas');
    } finally {
      await app.close();
    }
  });
});
