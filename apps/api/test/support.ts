import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AppModule } from '../src/app.module.js';
import type { PrismaService } from '../src/database/prisma.service.js';
import { setupApp } from '../src/setup-app.js';

export const password = 'senha-de-teste';

export async function startApp({ throttle }: { throttle: boolean }): Promise<INestApplication> {
  Logger.overrideLogger(false);
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (!throttle) builder.overrideGuard(ThrottlerGuard).useValue({ canActivate: () => true });
  const app = (await builder.compile()).createNestApplication();
  setupApp(app);
  return app.init();
}

/** Apaga tudo, e só aceita fazer isso no banco de testes. */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  const [db] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (db?.name !== 'payflow_test') throw new Error('Recusado: este não é o banco de testes');
  await prisma.auditLog.deleteMany();
  await prisma.webhookEvent.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.invoiceItem.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.product.deleteMany();
  await prisma.user.deleteMany();
}
