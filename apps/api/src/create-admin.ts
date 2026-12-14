import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { registerSchema } from './users/user.schemas.js';
import { UsersService } from './users/users.service.js';

// Cria o primeiro administrator com os dados ADMIN_* do .env. Uso: pnpm admin:create
const input = registerSchema.safeParse({
  name: process.env.ADMIN_NAME,
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
});
if (!input.success) {
  const problems = input.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`);
  console.error(
    `Preencha ADMIN_NAME, ADMIN_EMAIL e ADMIN_PASSWORD no .env\n${problems.join('\n')}`,
  );
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
try {
  const user = await app.get(UsersService).create(input.data, 'administrator');
  console.log(`Administrator criado: ${user.email}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await app.close();
}
