import { Injectable } from '@nestjs/common';
import { toDate, today } from '../common/dates.js';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { DashboardQuery, DashboardView } from './dashboard.schemas.js';

const TZ = 'America/Sao_Paulo';
type Total = { count: bigint; cents: bigint | null };
const total = ([row]: Total[]) => ({ count: Number(row!.count), cents: Number(row!.cents ?? 0) });

/** Todos os números saem de agregações no Postgres, sobre os dados gravados. */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary({ from, to, customerId }: DashboardQuery): Promise<DashboardView> {
    const db = this.prisma;
    const ofCustomer = customerId
      ? Prisma.sql`AND i.customer_id = ${customerId}::uuid`
      : Prisma.empty;
    const paidDay = Prisma.sql`(p.paid_at AT TIME ZONE ${TZ})::date`;
    const paidInPeriod = Prisma.sql`
      FROM payments p JOIN invoices i ON i.id = p.invoice_id
      WHERE p.status = 'approved' AND ${paidDay} BETWEEN ${from}::date AND ${to}::date ${ofCustomer}`;
    const now = toDate(today());
    // shortcut: sem cache nem índices extras; basta para o volume de uma demonstração.
    const [received, issued, open, overdue, pix, daily, topCustomers] = await Promise.all([
      db.$queryRaw<Total[]>`SELECT count(*) AS count, sum(p.amount_cents) AS cents ${paidInPeriod}`,
      db.$queryRaw<Total[]>`
        SELECT count(*) AS count, sum(i.amount_cents) AS cents FROM invoices i
        WHERE (i.created_at AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date
        ${ofCustomer}`,
      db.$queryRaw<Total[]>`
        SELECT count(*) AS count, sum(i.amount_cents) AS cents FROM invoices i
        WHERE i.status = 'pending' AND i.due_at >= ${now} ${ofCustomer}`,
      db.$queryRaw<Total[]>`
        SELECT count(*) AS count, sum(i.amount_cents) AS cents FROM invoices i
        WHERE i.status = 'pending' AND i.due_at < ${now} ${ofCustomer}`,
      db.$queryRaw<{ created: bigint; approved: bigint }[]>`
        SELECT count(*) AS created, count(*) FILTER (WHERE p.status = 'approved') AS approved
        FROM payments p JOIN invoices i ON i.id = p.invoice_id
        WHERE p.gateway_order_id IS NOT NULL
          AND (p.created_at AT TIME ZONE ${TZ})::date BETWEEN ${from}::date AND ${to}::date
          ${ofCustomer}`,
      db.$queryRaw<{ day: Date; cents: bigint }[]>`
        SELECT d::date AS day, coalesce(sum(p.amount_cents), 0) AS cents
        FROM generate_series(${from}::date, ${to}::date, interval '1 day') AS d
        LEFT JOIN (SELECT p.amount_cents, ${paidDay} AS paid_day ${paidInPeriod}) p
          ON p.paid_day = d::date
        GROUP BY d ORDER BY d`,
      db.$queryRaw<{ id: string; name: string; cents: bigint }[]>`
        SELECT c.id, c.name, sum(p.amount_cents) AS cents
        FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN customers c ON c.id = i.customer_id
        WHERE p.status = 'approved' AND ${paidDay} BETWEEN ${from}::date AND ${to}::date ${ofCustomer}
        GROUP BY c.id, c.name ORDER BY cents DESC, c.name LIMIT 5`,
    ]);
    const [{ created, approved } = { created: 0n, approved: 0n }] = pix;
    return {
      from,
      to,
      received: total(received),
      issued: total(issued),
      open: total(open),
      overdue: total(overdue),
      pixConversion: created ? Number(approved) / Number(created) : null,
      daily: daily.map((row) => ({
        day: row.day.toISOString().slice(0, 10),
        cents: Number(row.cents),
      })),
      topCustomers: topCustomers.map((row) => ({ ...row, cents: Number(row.cents) })),
    };
  }
}
