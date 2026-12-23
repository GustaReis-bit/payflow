import { Body, Controller, Get, Headers, HttpCode, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Public, Roles } from '../auth/access.js';
import type { Page } from '../common/pagination.js';
import {
  eventPageSchema,
  listEventsSchema,
  notificationSchema,
  type EventView,
  type ListEventsQuery,
  type Notification,
} from './webhook.schemas.js';
import { WebhooksService } from './webhooks.service.js';

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post('mercado-pago')
  @Public()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Recebe notificações do Mercado Pago (assinadas com x-signature)',
    description:
      'Responde 200 assim que o evento é guardado. O processamento acontece no worker, ' +
      'que consulta a order no Mercado Pago antes de mudar qualquer cobrança.',
  })
  @ApiOkResponse({ description: 'Evento guardado, ou repetido e ignorado' })
  @ApiUnauthorizedResponse({ description: 'Assinatura ausente ou inválida' })
  @ApiServiceUnavailableResponse({ description: 'MERCADO_PAGO_WEBHOOK_SECRET não configurada' })
  async mercadoPago(
    @Headers('x-signature') signature: string | undefined,
    @Headers('x-request-id') requestId: string | undefined,
    @Query('data.id') dataId: string | undefined,
    @Body({ schema: notificationSchema }) body: Notification,
  ): Promise<{ received: true }> {
    await this.webhooks.receive({ signature, requestId, dataId }, body);
    return { received: true };
  }

  @Get('events')
  @Roles('administrator')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista os webhooks recebidos (administrator)' })
  @ApiOkResponse({ standardSchema: eventPageSchema })
  list(@Query({ schema: listEventsSchema }) query: ListEventsQuery): Promise<Page<EventView>> {
    return this.webhooks.list(query);
  }
}
