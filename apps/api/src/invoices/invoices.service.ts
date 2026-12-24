import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { recordAudit } from '../audit/audit.js';
import { toCsv } from '../common/csv.js';
import { toDate, toDay, today } from '../common/dates.js';
import { PAGE_SIZE, pageArgs, type Page } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import type { Invoice, Prisma } from '../generated/prisma/client.js';
import type {
  CreateInvoiceInput,
  DisplayStatus,
  ExportInvoicesQuery,
  InvoiceDetailView,
  InvoiceView,
  ListInvoicesQuery,
} from './invoice.schemas.js';

/** shortcut: corta em 10 mil linhas; paginar a exportação se um dia passar disso. */
const EXPORT_LIMIT = 10_000;
const statusLabel: Record<DisplayStatus, string> = {
  pending: 'Pendente',
  overdue: 'Vencida',
  paid: 'Paga',
  canceled: 'Cancelada',
};

const customer = { select: { id: true, name: true } };

function toView(invoice: Invoice & { customer: InvoiceView['customer'] }): InvoiceView {
  const dueAt = toDay(invoice.dueAt);
  return {
    id: invoice.id,
    number: invoice.number,
    customer: invoice.customer,
    amountCents: Number(invoice.amountCents),
    currency: invoice.currency,
    status: invoice.status === 'pending' && dueAt < today() ? 'overdue' : invoice.status,
    dueAt,
    createdAt: invoice.createdAt.toISOString(),
  };
}

function statusFilter(status: DisplayStatus | undefined): Prisma.InvoiceWhereInput {
  if (status === 'overdue') return { status: 'pending', dueAt: { lt: toDate(today()) } };
  if (status === 'pending') return { status, dueAt: { gte: toDate(today()) } };
  return { status };
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  async list({ page, status, customerId }: ListInvoicesQuery): Promise<Page<InvoiceView>> {
    const where = { ...statusFilter(status), customerId };
    const [invoices, total] = await this.prisma.$transaction([
      this.prisma.invoice.findMany({
        where,
        include: { customer },
        orderBy: { number: 'desc' },
        ...pageArgs(page),
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return { items: invoices.map(toView), total, page, pageSize: PAGE_SIZE };
  }

  /** Planilha das cobranças filtradas. Sem documento nem contato do cliente. */
  async exportCsv({ status, customerId }: ExportInvoicesQuery): Promise<string> {
    const invoices = await this.prisma.invoice.findMany({
      where: { ...statusFilter(status), customerId },
      include: { customer },
      orderBy: { number: 'desc' },
      take: EXPORT_LIMIT,
    });
    const rows = invoices
      .map(toView)
      .map((invoice) => [
        invoice.number,
        invoice.customer.name,
        statusLabel[invoice.status],
        (invoice.amountCents / 100).toFixed(2).replace('.', ','),
        invoice.dueAt,
        invoice.createdAt.slice(0, 10),
      ]);
    return toCsv([
      ['Número', 'Cliente', 'Situação', 'Valor (R$)', 'Vencimento', 'Criada em'],
      ...rows,
    ]);
  }

  async get(id: string): Promise<InvoiceDetailView> {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        customer,
        items: { orderBy: { id: 'asc' } },
        payments: { orderBy: { id: 'desc' }, take: 1 },
      },
    });
    if (!invoice) throw new NotFoundException('Cobrança não encontrada');
    const history = await this.prisma.auditLog.findMany({
      where: { targetType: 'invoice', targetId: id },
      include: { actor: { select: { name: true } } },
      orderBy: { id: 'asc' },
    });
    const pix = invoice.payments[0];
    return {
      ...toView(invoice),
      pix: pix
        ? {
            status: pix.status,
            qrCode: pix.status === 'pending' ? pix.qrCode : null,
            expiresAt: pix.expiresAt?.toISOString() ?? null,
          }
        : null,
      items: invoice.items.map(({ productId, name, unitPriceCents, quantity }) => ({
        productId,
        name,
        unitPriceCents: Number(unitPriceCents),
        quantity,
      })),
      history: history.map((entry) => ({
        id: entry.id,
        action: entry.action,
        actorName: entry.actor?.name ?? null,
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  }

  async create(input: CreateInvoiceInput, actorUserId: string): Promise<InvoiceDetailView> {
    const id = await this.prisma.$transaction(async (tx) => {
      const target = await tx.customer.findUnique({ where: { id: input.customerId } });
      if (!target || target.archivedAt) {
        throw new BadRequestException('Este cliente não existe ou está arquivado');
      }
      const products = await tx.product.findMany({
        where: { id: { in: input.items.map((item) => item.productId) }, status: 'active' },
      });
      const items = input.items.map(({ productId, quantity }) => {
        const product = products.find((p) => p.id === productId);
        if (!product) throw new BadRequestException('Um dos produtos não existe ou está inativo');
        return { productId, name: product.name, unitPriceCents: product.priceCents, quantity };
      });
      const amountCents = items.reduce(
        (sum, item) => sum + item.unitPriceCents * BigInt(item.quantity),
        0n,
      );
      const created = await tx.invoice.create({
        data: {
          customerId: target.id,
          amountCents,
          dueAt: toDate(input.dueAt),
          items: { create: items },
        },
      });
      await recordAudit(tx, {
        actorUserId,
        action: 'invoice.created',
        targetId: created.id,
        metadata: { amountCents: Number(amountCents) },
      });
      return created.id;
    });
    return this.get(id);
  }

  async cancel(id: string, actorUserId: string): Promise<InvoiceDetailView> {
    // Primeiro no gateway: uma cobrança cancelada não pode continuar com um PIX pagável.
    await this.payments.closeOpen(id);
    await this.prisma.$transaction(async (tx) => {
      // A condição no próprio UPDATE impede cancelar uma cobrança que acabou de mudar.
      const { count } = await tx.invoice.updateMany({
        where: { id, status: 'pending' },
        data: { status: 'canceled' },
      });
      if (await tx.payment.findFirst({ where: { invoiceId: id, status: 'pending' } })) {
        throw new ConflictException('Um PIX acabou de ser gerado. Tente cancelar de novo');
      }
      if (count === 0) {
        const exists = await tx.invoice.findUnique({ where: { id } });
        if (!exists) throw new NotFoundException('Cobrança não encontrada');
        throw new ConflictException('Só é possível cancelar uma cobrança em aberto');
      }
      await recordAudit(tx, { actorUserId, action: 'invoice.canceled', targetId: id });
    });
    return this.get(id);
  }
}
