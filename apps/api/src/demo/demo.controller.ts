import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../auth/access.js';
import { idSchema } from '../common/pagination.js';
import { DemoService } from './demo.service.js';

@ApiTags('demo')
@ApiBearerAuth()
@Controller('invoices')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Post(':id/pix/simulate-payment')
  @HttpCode(202)
  @Roles('administrator', 'operator')
  @ApiOperation({
    summary: 'Paga o PIX no Mercado Pago simulado (só no modo demonstração)',
    description: 'A cobrança muda quando o webhook é processado, como no fluxo real.',
  })
  @ApiAcceptedResponse({ description: 'Pagamento simulado e aviso enviado' })
  @ApiConflictResponse({ description: 'A cobrança não tem PIX aberto' })
  @ApiNotFoundResponse({ description: 'O modo demonstração está desligado' })
  simulatePayment(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    return this.demo.simulatePayment(id);
  }
}
