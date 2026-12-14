import 'reflect-metadata';
import { setTimeout } from 'node:timers/promises';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/setup-app.js';

// Exige o Postgres e o Redis reais: docker compose up -d --wait
describe('Health check com Postgres e Redis reais', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(() => app?.close());

  it('confirma as duas dependências', async () => {
    // A API responde 503 até o Redis terminar de conectar, como numa subida normal.
    const http = request(app.getHttpServer());
    let response = await http.get('/health/ready');
    for (let i = 0; i < 20 && response.status !== 200; i++) {
      await setTimeout(100);
      response = await http.get('/health/ready');
    }
    const { body, status } = response;
    expect(status).toBe(200);
    expect(body.details.postgres.status).toBe('up');
    expect(body.details.redis.status).toBe('up');
  });
});
