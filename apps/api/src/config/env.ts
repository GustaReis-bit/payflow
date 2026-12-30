import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    WEB_ORIGIN: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    // Cadastros e logins por minuto, por endereço. Os testes de interface aumentam, porque
    // todos os navegadores deles vêm do mesmo endereço.
    AUTH_RATE_LIMIT: z.coerce.number().int().min(1).default(10),
    JWT_SECRET: z.string().min(32, 'use pelo menos 32 caracteres (openssl rand -hex 32)'),
    DOCUMENT_ENCRYPTION_KEY: z
      .string()
      .regex(/^[0-9a-f]{64}$/i, 'use 64 caracteres hexadecimais (openssl rand -hex 32)'),
    // Opcional: sem ele a API sobe normalmente e só o PIX fica indisponível.
    MERCADO_PAGO_ACCESS_TOKEN: z.string().trim().default(''),
    // Chave secreta dos webhooks, do painel do Mercado Pago. Sem ela, todo webhook é recusado.
    MERCADO_PAGO_WEBHOOK_SECRET: z.string().trim().default(''),
    /** Só os testes mudam este endereço, para usar um Mercado Pago simulado. */
    MERCADO_PAGO_API_URL: z.url({ protocol: /^https?$/ }).default('https://api.mercadopago.com'),
    /** Modo demonstração: a API sobe um Mercado Pago simulado. Ligado só pelo pnpm dev:demo. */
    DEMO_MODE: z.stringbool().default(false),
  })
  .refine((env) => !(env.DEMO_MODE && env.NODE_ENV === 'production'), {
    path: ['DEMO_MODE'],
    message: 'o modo demonstração não pode ser ligado em produção',
  })
  .refine(
    (env) =>
      !env.DEMO_MODE ||
      ['127.0.0.1', 'localhost'].includes(new URL(env.MERCADO_PAGO_API_URL).hostname),
    {
      path: ['MERCADO_PAGO_API_URL'],
      message: 'no modo demonstração, aponte para o Mercado Pago simulado (127.0.0.1)',
    },
  );

export type Env = z.infer<typeof schema>;

/** Token de injeção das variáveis de ambiente já validadas. */
export const ENV = Symbol('ENV');

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  // Só o nome da variável e o motivo: o valor pode conter senha.
  const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  throw new Error(`Variáveis de ambiente inválidas (veja .env.example)\n${problems.join('\n')}`);
}
