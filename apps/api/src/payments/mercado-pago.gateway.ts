import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
import { ENV, type Env } from '../config/env.js';
import {
  GatewayRejectedError,
  PaymentGateway,
  type GatewayOrder,
  type GatewayStatus,
} from './payment-gateway.js';

const TIMEOUT_MS = 10_000;

/** Pagador fictício da documentação. "APRO" faz o sandbox aprovar o PIX sozinho. */
const TEST_PAYER = { email: 'test_payer@example.com', first_name: 'APRO' };

const orderSchema = z.object({
  id: z.string().min(1),
  external_reference: z.string(),
  total_amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  status: z.string(),
  status_detail: z.string().optional(),
  transactions: z
    .object({
      payments: z.array(
        z.object({
          payment_method: z
            .object({ qr_code: z.string().optional(), ticket_url: z.string().optional() })
            .optional(),
        }),
      ),
    })
    .optional(),
});

/** Situações da order: ver docs/decisions/0004-pix-em-sandbox.md */
function statusOf(status: string, detail?: string): GatewayStatus | null {
  if (status === 'processed') return detail === 'accredited' ? 'approved' : null;
  if (['created', 'processing', 'action_required'].includes(status)) return 'pending';
  if (detail === 'expired' || status === 'expired') return 'expired';
  if (status === 'canceled' || status === 'failed') return status;
  return null;
}

export const toAmount = (cents: number): string =>
  `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;

@Injectable()
export class MercadoPagoGateway extends PaymentGateway {
  private readonly logger = new Logger(MercadoPagoGateway.name);

  constructor(@Inject(ENV) private readonly env: Env) {
    super();
  }

  async createPix({
    reference,
    amountCents,
    expiresInMinutes,
  }: Parameters<PaymentGateway['createPix']>[0]): Promise<GatewayOrder> {
    const amount = toAmount(amountCents);
    const { order, ticketUrl } = await this.call('POST', '/v1/orders', reference, {
      type: 'online',
      processing_mode: 'automatic',
      external_reference: reference,
      total_amount: amount,
      payer: TEST_PAYER,
      transactions: {
        payments: [
          {
            amount,
            payment_method: { id: 'pix', type: 'bank_transfer' },
            expiration_time: `PT${expiresInMinutes}M`,
          },
        ],
      },
    });
    // O token de teste tem o mesmo prefixo do real. Sem sinal de sandbox, o QR Code nem aparece.
    if (!ticketUrl?.includes('/sandbox/')) {
      this.logger.error(`Order ${order.id} não parece ser do sandbox: cancelando`);
      await this.cancelOrder(order.id);
      throw new GatewayRejectedError(
        'O PIX foi bloqueado porque a credencial não parece ser de teste',
      );
    }
    return order;
  }

  async getOrder(id: string): Promise<GatewayOrder> {
    return (await this.call('GET', `/v1/orders/${encodeURIComponent(id)}`)).order;
  }

  async cancelOrder(id: string): Promise<void> {
    await this.call('POST', `/v1/orders/${encodeURIComponent(id)}/cancel`, `cancel-${id}`);
  }

  private async call(method: string, path: string, idempotencyKey?: string, body?: object) {
    const token = this.env.MERCADO_PAGO_ACCESS_TOKEN;
    if (!token) {
      throw new ServiceUnavailableException(
        'O PIX ainda não foi configurado. Preencha MERCADO_PAGO_ACCESS_TOKEN no .env',
      );
    }
    let response: Response;
    let json: unknown;
    try {
      response = await fetch(new URL(path, this.env.MERCADO_PAGO_API_URL), {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(idempotencyKey && { 'X-Idempotency-Key': idempotencyKey }),
          ...(body && { 'Content-Type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: 'error',
      });
      json = await response.json();
    } catch (error) {
      this.logger.warn(`${method} /v1/orders sem resposta: ${(error as Error).name}`);
      throw new BadGatewayException('O Mercado Pago não respondeu. Tente de novo');
    }
    if (!response.ok) {
      const codes = z
        .object({ errors: z.array(z.object({ code: z.string() })) })
        .safeParse(json).data;
      const reason = codes?.errors.map(({ code }) => code).join(', ') ?? 'sem código';
      this.logger.warn(`${method} /v1/orders respondeu ${response.status}: ${reason}`);
      // Nestes casos a order pode existir, então vale repetir com a mesma chave.
      if (response.status >= 500 || [408, 409, 425, 429].includes(response.status)) {
        throw new BadGatewayException('O Mercado Pago está indisponível. Tente de novo');
      }
      throw new GatewayRejectedError('O Mercado Pago recusou o pedido. Veja o log da API');
    }
    const parsed = orderSchema.safeParse(json);
    if (!parsed.success) {
      const fields = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
      this.logger.error(`Resposta inesperada do Mercado Pago em: ${fields}`);
      throw new BadGatewayException('O Mercado Pago enviou uma resposta inesperada');
    }
    const { id, external_reference, total_amount, status, status_detail, transactions } =
      parsed.data;
    const pix = transactions?.payments[0]?.payment_method;
    const order: GatewayOrder = {
      id,
      reference: external_reference,
      amountCents: Math.round(Number(total_amount) * 100),
      status: statusOf(status, status_detail),
      qrCode: pix?.qr_code || null,
    };
    return { order, ticketUrl: pix?.ticket_url };
  }
}
