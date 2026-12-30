import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { signatureFor } from '../webhooks/signature.js';
import { FakeMercadoPago } from './fake-mercado-pago.js';

/**
 * Modo demonstração: sobe o Mercado Pago simulado dentro da API e faz o papel do aplicativo
 * do banco. A confirmação segue o caminho real: webhook assinado, fila e consulta ao gateway.
 */
@Injectable()
export class DemoService implements OnModuleInit, OnApplicationShutdown {
  private gateway: FakeMercadoPago | null = null;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.env.DEMO_MODE) return;
    this.gateway = new FakeMercadoPago();
    await this.gateway.listen(Number(new URL(this.env.MERCADO_PAGO_API_URL).port));
  }

  onApplicationShutdown(): void {
    this.gateway?.close();
  }

  /** Paga o PIX aberto da cobrança no gateway simulado e avisa a API, como o Mercado Pago faria. */
  async simulatePayment(invoiceId: string): Promise<void> {
    if (!this.gateway) throw new NotFoundException();
    const payment = await this.prisma.payment.findFirst({
      where: { invoiceId, status: 'pending', gatewayOrderId: { not: null } },
    });
    const orderId = payment?.gatewayOrderId;
    if (!orderId || !this.gateway.orders.has(orderId)) {
      throw new ConflictException('Esta cobrança não tem um PIX aberto para pagar');
    }
    this.gateway.set(orderId, 'processed', 'accredited');

    const requestId = crypto.randomUUID();
    const ts = String(Date.now());
    const signature = signatureFor(
      { dataId: orderId, requestId, ts },
      this.env.MERCADO_PAGO_WEBHOOK_SECRET,
    );
    const url = `http://127.0.0.1:${this.env.API_PORT}/webhooks/mercado-pago?data.id=${orderId}&type=order`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-request-id': requestId,
        'x-signature': signature,
      },
      body: JSON.stringify({ type: 'order', action: 'order.processed', data: { id: orderId } }),
    });
    if (!response.ok) throw new Error(`O webhook simulado recebeu ${response.status}`);
  }
}
