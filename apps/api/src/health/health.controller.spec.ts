import 'reflect-metadata';
import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ENV, parseEnv } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';
import { setupApp } from '../setup-app.js';

const origin = 'http://localhost:5173';
const env = parseEnv({
  WEB_ORIGIN: origin,
  DATABASE_URL: 'postgresql://u:p@localhost:1/db',
  REDIS_URL: 'redis://localhost:1',
  JWT_SECRET: 'x'.repeat(32),
  DOCUMENT_ENCRYPTION_KEY: 'ab'.repeat(32),
});

describe('HealthController', () => {
  let app: INestApplication;
  let postgres: () => Promise<void>;
  let redis: () => Promise<void>;

  beforeAll(async () => {
    Logger.overrideLogger(false);
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(PrismaService)
      .useValue({ ping: () => postgres() })
      .overrideProvider(RedisService)
      .useValue({ ping: () => redis() })
      .compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
  });

  beforeEach(() => {
    postgres = redis = async () => {};
  });

  afterAll(() => app.close());

  it('/health/ready responde 200 com a latência de cada dependência', async () => {
    const { body } = await request(app.getHttpServer()).get('/health/ready').expect(200);
    expect(body.details).toEqual({
      postgres: { status: 'up', latencyMs: expect.any(Number) },
      redis: { status: 'up', latencyMs: expect.any(Number) },
    });
  });

  it('/health/ready responde 503 e não expõe o motivo da falha', async () => {
    redis = () => Promise.reject(new Error('ECONNREFUSED senha-interna'));
    const { body, text } = await request(app.getHttpServer()).get('/health/ready').expect(503);
    expect(body.details.postgres.status).toBe('up');
    expect(body.details.redis).toEqual({ status: 'down' });
    expect(text).not.toContain('senha-interna');
  });

  it('/health/ready não fica preso se a dependência não responder', async () => {
    postgres = () => new Promise(() => {});
    const { body } = await request(app.getHttpServer()).get('/health/ready').expect(503);
    expect(body.details.postgres.status).toBe('down');
  });

  it('/health/live responde mesmo com as dependências fora do ar', async () => {
    postgres = redis = () => Promise.reject(new Error('fora'));
    await request(app.getHttpServer()).get('/health/live').expect(200, { status: 'ok' });
  });

  it('libera CORS só para a origem configurada', async () => {
    const http = request(app.getHttpServer());
    const allowed = await http.get('/health/live').set('Origin', origin);
    const denied = await http.get('/health/live').set('Origin', 'https://outro.example');
    expect(allowed.headers['access-control-allow-origin']).toBe(origin);
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('publica o contrato OpenAPI', async () => {
    const { body } = await request(app.getHttpServer()).get('/docs-json').expect(200);
    expect(Object.keys(body.paths)).toEqual(
      expect.arrayContaining(['/health/live', '/health/ready', '/auth/login', '/users']),
    );
  });
});
