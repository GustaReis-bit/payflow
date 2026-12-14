import { BadGatewayException } from '@nestjs/common';

export type GatewayStatus = 'pending' | 'approved' | 'canceled' | 'expired' | 'failed';

export interface GatewayOrder {
  id: string;
  /** Referência enviada na criação: o id do nosso pagamento. */
  reference: string;
  amountCents: number;
  /** Nulo quando o gateway informa algo que esta fase não trata, como um estorno. */
  status: GatewayStatus | null;
  qrCode: string | null;
}

/** Contrato que qualquer gateway precisa cumprir. Também serve de token de injeção no Nest. */
export abstract class PaymentGateway {
  /** Repetir a chamada com a mesma referência não pode criar um segundo pagamento. */
  abstract createPix(input: {
    reference: string;
    amountCents: number;
    expiresInMinutes: number;
  }): Promise<GatewayOrder>;
  abstract getOrder(id: string): Promise<GatewayOrder>;
  abstract cancelOrder(id: string): Promise<void>;
}

/** O gateway respondeu que não. Sem resposta clara, o erro é só BadGatewayException. */
export class GatewayRejectedError extends BadGatewayException {}
