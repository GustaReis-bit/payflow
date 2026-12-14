import { execFileSync } from 'node:child_process';

/** Troca o banco do .env por um exclusivo dos testes e aplica as migrations nele. */
export default function globalSetup() {
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = '/payflow_test';
  process.env.DATABASE_URL = url.href;
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], { stdio: 'pipe' });
}
