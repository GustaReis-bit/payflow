import { z } from 'zod';
import { idSchema } from '../common/pagination.js';

const day = z.iso.date('Data inválida');
const MAX_DAYS = 366;

export const dashboardQuerySchema = z
  .object({ from: day, to: day, customerId: idSchema.optional() })
  .refine(({ from, to }) => from <= to, { message: 'O início vem depois do fim', path: ['from'] })
  .refine(({ from, to }) => (Date.parse(to) - Date.parse(from)) / 86_400_000 < MAX_DAYS, {
    message: 'Escolha um período de até 1 ano',
    path: ['from'],
  });
export type DashboardQuery = z.output<typeof dashboardQuerySchema>;

const total = z.object({ count: z.int(), cents: z.int() });

export const dashboardSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  /** Pagamentos confirmados no período, pelo dia do pagamento em São Paulo. */
  received: total,
  /** Cobranças criadas no período. */
  issued: total,
  /** Situação de agora, sem depender do período. */
  open: total,
  overdue: total,
  /** PIX gerados no período que foram pagos, de 0 a 1. Nulo sem PIX gerado. */
  pixConversion: z.number().nullable(),
  daily: z.array(z.object({ day: z.iso.date(), cents: z.int() })),
  topCustomers: z.array(z.object({ id: z.uuid(), name: z.string(), cents: z.int() })),
});
export type DashboardView = z.output<typeof dashboardSchema>;
