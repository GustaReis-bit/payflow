import { Module } from '@nestjs/common';
import { MercadoPagoGateway } from './mercado-pago.gateway.js';
import { PaymentGateway } from './payment-gateway.js';
import { PaymentsService } from './payments.service.js';

@Module({
  providers: [PaymentsService, { provide: PaymentGateway, useClass: MercadoPagoGateway }],
  exports: [PaymentsService],
})
export class PaymentsModule {}
