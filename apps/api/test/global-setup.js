import { execFileSync } from 'node:child_process';

/** Troca o banco e o Redis do .env por outros, exclusivos dos testes, e aplica as migrations. */
export default function globalSetup() {
  const redis = new URL(process.env.REDIS_URL);
  redis.pathname = '/1';
  process.env.REDIS_URL = redis.href;
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = '/payflow_test';
  process.env.DATABASE_URL = url.href;
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], { stdio: 'pipe' });
}
