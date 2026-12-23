import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import { PAGE_SIZE, pageArgs, type Page } from '../common/pagination.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import type { WebhookEvent } from '../generated/prisma/client.js';
import { GatewayRejectedError } from '../payments/payment-gateway.js';
import { PaymentsService } from '../payments/payments.service.js';
import { isValidSignature } from './signature.js';
import type { EventView, ListEventsQuery, Notification } from './webhook.schemas.js';
import { WebhookQueue } from './webhook-queue.js';

/** A documentação do Mercado Pago escreve o tópico das orders das duas formas. */
const ORDER_TOPICS = ['order', 'orders'];
/** Ids e request-ids do Mercado Pago são curtos e sem símbolos; o resto nem chega ao banco. */
const SAFE_ID = /^[\w.:-]{1,200}$/;

interface Delivery {
  signature?: string;
  requestId?: string;
  dataId?: string;
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly queue: WebhookQueue,
  ) {}

  /** Confere a assinatura, guarda o evento e só então o entrega ao worker. */
  async receive({ signature, requestId = '', dataId = '' }: Delivery, body: Notification) {
    const secret = this.env.MERCADO_PAGO_WEBHOOK_SECRET;
    if (!secret) throw new ServiceUnavailableException('Os webhooks ainda não foram configurados');
    const signed =
      SAFE_ID.test(requestId) &&
      SAFE_ID.test(dataId) &&
      isValidSignature(signature, { dataId, requestId }, secret);
    if (!signed) {
      this.logger.warn('Webhook recusado: assinatura inválida');
      throw new UnauthorizedException('Assinatura inválida');
    }

    await this.prisma.webhookEvent.createMany({
      data: {
        requestId,
        topic: body.type,
        action: body.action,
        resourceId: dataId,
        liveMode: body.live_mode,
        status: ORDER_TOPICS.includes(body.type) ? 'received' : 'ignored',
      },
      skipDuplicates: true, // Entrega repetida: o primeiro registro vale.
    });
    const event = await this.prisma.webhookEvent.findUniqueOrThrow({ where: { requestId } });
    if (event.status === 'received') await this.enqueue(event.id);
  }

  /** Executado pelo worker. Erros normais voltam para a fila; recusas do gateway, não. */
  async process(eventId: string): Promise<void> {
    const event = await this.prisma.webhookEvent.findUnique({ where: { id: eventId } });
    if (event?.status !== 'received') return;
    await this.prisma.webhookEvent.update({
      where: { id: eventId },
      data: { attempts: { increment: 1 } },
    });
    try {
      const result = await this.payments.syncOrder(event.resourceId);
      await this.prisma.webhookEvent.updateMany({
        where: { id: eventId, status: 'received' },
        data: {
          status: result === 'updated' ? 'processed' : 'ignored',
          processedAt: new Date(),
          lastError: null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.webhookEvent.update({
        where: { id: eventId },
        data: { lastError: message.slice(0, 300) },
      });
      if (error instanceof GatewayRejectedError) throw new UnrecoverableError(message);
      throw error;
    }
  }

  /** Chamado pelo worker depois da última tentativa. */
  async markFailed(eventId: string): Promise<void> {
    await this.prisma.webhookEvent.updateMany({
      where: { id: eventId, status: 'received' },
      data: { status: 'failed' },
    });
  }

  /** A cada 5 minutos: devolve à fila o que se perdeu e confere os PIX que seguem abertos. */
  async reconcile(): Promise<void> {
    const stuck = await this.prisma.webhookEvent.findMany({
      where: { status: 'received', receivedAt: { lt: new Date(Date.now() - 60_000) } },
      select: { id: true },
      take: 100,
    });
    for (const { id } of stuck) await this.enqueue(id);
    await this.payments.refreshOpen();
  }

  async list({ page, status }: ListEventsQuery): Promise<Page<EventView>> {
    const where = { status };
    const [events, total] = await this.prisma.$transaction([
      this.prisma.webhookEvent.findMany({ where, orderBy: { id: 'desc' }, ...pageArgs(page) }),
      this.prisma.webhookEvent.count({ where }),
    ]);
    return { items: events.map(toView), total, page, pageSize: PAGE_SIZE };
  }

  private async enqueue(id: string): Promise<void> {
    try {
      await this.queue.add(id);
    } catch (error) {
      this.logger.warn(`Evento ${id} fica para a reconciliação: ${String(error)}`);
    }
  }
}

const toView = (event: WebhookEvent): EventView => ({
  ...event,
  receivedAt: event.receivedAt.toISOString(),
  processedAt: event.processedAt?.toISOString() ?? null,
});
