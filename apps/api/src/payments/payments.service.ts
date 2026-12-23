import {
  BadGatewayException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { recordAudit } from '../audit/audit.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Payment, Prisma } from '../generated/prisma/client.js';
import { GatewayRejectedError, PaymentGateway, type GatewayOrder } from './payment-gateway.js';

const EXPIRES_IN_MINUTES = 60;

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: PaymentGateway,
  ) {}

  /** Gera o PIX da cobrança, ou mantém o que já está aberto. */
  async createPix(invoiceId: string, actorUserId: string): Promise<void> {
    const current = await this.findOpen(invoiceId);
    if (current?.expiresAt && current.expiresAt <= new Date()) await this.closeOpen(invoiceId);

    const payment = await this.prisma.$transaction(async (tx) => {
      const invoice = await this.lockInvoice(tx, invoiceId);
      if (invoice.status !== 'pending') {
        throw new ConflictException('Esta cobrança não está mais em aberto');
      }
      const open = await tx.payment.findFirst({ where: { invoiceId, status: 'pending' } });
      return open ?? tx.payment.create({ data: { invoiceId, amountCents: invoice.amountCents } });
    });
    if (payment.gatewayOrderId) return;

    // Fora da transação, para não segurar o banco durante a chamada externa. Se ela falhar sem
    // resposta, o pagamento continua aberto e a próxima tentativa repete a mesma chave.
    let order: GatewayOrder;
    try {
      order = await this.gateway.createPix({
        reference: payment.id,
        amountCents: Number(payment.amountCents),
        expiresInMinutes: EXPIRES_IN_MINUTES,
      });
      this.assertMatches(payment, order);
      if (!order.qrCode) throw new GatewayRejectedError('O Mercado Pago não enviou o QR Code');
    } catch (error) {
      if (error instanceof GatewayRejectedError) {
        await this.prisma.payment.updateMany({
          where: { id: payment.id, status: 'pending', gatewayOrderId: null },
          data: { status: 'failed' },
        });
      }
      throw error;
    }

    const saved = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id: payment.id, status: 'pending', gatewayOrderId: null },
        data: {
          gatewayOrderId: order.id,
          qrCode: order.qrCode,
          expiresAt: new Date(Date.now() + EXPIRES_IN_MINUTES * 60_000),
        },
      });
      if (count === 1) {
        await recordAudit(tx, { actorUserId, action: 'invoice.pix_created', targetId: invoiceId });
        return true;
      }
      // Outro pedido simultâneo pode ter gravado esta mesma order.
      const now = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
      return now.gatewayOrderId === order.id;
    });
    if (!saved) {
      await this.gateway.cancelOrder(order.id);
      throw new ConflictException('A cobrança mudou enquanto o PIX era gerado');
    }
  }

  /** Pergunta ao gateway se o PIX aberto mudou. Nada que venha do navegador define a situação. */
  async refresh(invoiceId: string): Promise<void> {
    const open = await this.findOpen(invoiceId);
    if (open?.gatewayOrderId) {
      await this.settle(open, await this.gateway.getOrder(open.gatewayOrderId));
    }
  }

  /**
   * Confere no gateway a order avisada por um webhook. O aviso só diz qual order olhar: a
   * situação vem da consulta, então avisos repetidos, atrasados ou fora de ordem não mudam nada.
   */
  async syncOrder(orderId: string): Promise<'updated' | 'unknown'> {
    const order = await this.gateway.getOrder(orderId);
    const payment = await this.prisma.payment.findUnique({ where: { gatewayOrderId: order.id } });
    if (payment) {
      await this.settle(payment, order);
      return 'updated';
    }
    // O aviso pode chegar antes de createPix gravar o id da order: tenta de novo mais tarde.
    const ours = z.uuid().safeParse(order.reference).success
      ? await this.prisma.payment.findUnique({ where: { id: order.reference } })
      : null;
    if (ours?.status === 'pending' && !ours.gatewayOrderId) {
      throw new Error(`Order ${order.id} ainda não foi registrada`);
    }
    return 'unknown';
  }

  /** Reconciliação: confere no gateway cada PIX que continua aberto, mesmo sem webhook. */
  async refreshOpen(): Promise<void> {
    // shortcut: 100 por rodada, um de cada vez; paralelizar se houver muitos PIX abertos.
    const open = await this.prisma.payment.findMany({
      where: { status: 'pending', gatewayOrderId: { not: null } },
      select: { invoiceId: true },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    for (const { invoiceId } of open) {
      await this.refresh(invoiceId).catch((error: unknown) =>
        this.logger.warn(`Reconciliação da cobrança ${invoiceId} falhou: ${String(error)}`),
      );
    }
  }

  /** Encerra o PIX aberto. Se ele foi pago nesse meio-tempo, a cobrança fica paga. */
  async closeOpen(invoiceId: string): Promise<void> {
    const open = await this.findOpen(invoiceId);
    if (!open) return;
    if (!open.gatewayOrderId) {
      await this.prisma.payment.updateMany({
        where: { id: open.id, status: 'pending', gatewayOrderId: null },
        data: { status: 'canceled' },
      });
      return;
    }
    try {
      await this.gateway.cancelOrder(open.gatewayOrderId);
    } catch (error) {
      // Paga, expirada ou já cancelada: a consulta abaixo diz qual.
      this.logger.warn(`Order ${open.gatewayOrderId} não foi cancelada: ${String(error)}`);
    }
    await this.refresh(invoiceId);
    if (await this.findOpen(invoiceId)) {
      throw new ConflictException('O PIX ainda está em processamento. Tente de novo em instantes');
    }
  }

  private findOpen(invoiceId: string): Promise<Payment | null> {
    return this.prisma.payment.findFirst({ where: { invoiceId, status: 'pending' } });
  }

  private async settle(payment: Payment, order: GatewayOrder): Promise<void> {
    this.assertMatches(payment, order);
    const { status } = order;
    if (!status || status === 'pending') return;
    const { invoiceId } = payment;

    await this.prisma.$transaction(async (tx) => {
      const invoice = await this.lockInvoice(tx, invoiceId);
      const { count } = await tx.payment.updateMany({
        where: { id: payment.id, status: 'pending' },
        data: { status, paidAt: status === 'approved' ? new Date() : null },
      });
      if (count === 0) return; // Outra consulta já registrou o resultado.
      if (status === 'expired') {
        await recordAudit(tx, { action: 'invoice.pix_expired', targetId: invoiceId });
      }
      if (status !== 'approved') return;
      if (invoice.status !== 'pending') {
        this.logger.error(`Pagamento ${payment.id} aprovado em cobrança ${invoice.status}`);
        return;
      }
      await tx.invoice.update({ where: { id: invoiceId }, data: { status: 'paid' } });
      await recordAudit(tx, {
        action: 'invoice.paid',
        targetId: invoiceId,
        metadata: { paymentId: payment.id },
      });
    });
  }

  private assertMatches(payment: Payment, order: GatewayOrder): void {
    const sameAmount = order.amountCents === Number(payment.amountCents);
    if (order.reference === payment.id && sameAmount) return;
    this.logger.error(`Order ${order.id} não corresponde ao pagamento ${payment.id}`);
    throw new BadGatewayException('A resposta do Mercado Pago não corresponde a esta cobrança');
  }

  /** Pagar, cancelar e gerar PIX disputam a mesma linha: um espera o outro terminar. */
  private async lockInvoice(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${id}::uuid FOR UPDATE`;
    const invoice = await tx.invoice.findUnique({ where: { id } });
    if (!invoice) throw new NotFoundException('Cobrança não encontrada');
    return invoice;
  }
}
