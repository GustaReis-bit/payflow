import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Roles } from '../auth/access.js';
import { idSchema, type Page } from '../common/pagination.js';
import type { PublicUser } from '../users/user.schemas.js';
import {
  createInvoiceSchema,
  invoiceDetailSchema,
  invoicePageSchema,
  listInvoicesSchema,
  type CreateInvoiceInput,
  type InvoiceDetailView,
  type InvoiceView,
  type ListInvoicesQuery,
} from './invoice.schemas.js';
import { InvoicesService } from './invoices.service.js';

@ApiTags('invoices')
@ApiBearerAuth()
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  @ApiOperation({ summary: 'Lista cobranças, com filtro por situação e cliente' })
  @ApiOkResponse({ standardSchema: invoicePageSchema })
  list(
    @Query({ schema: listInvoicesSchema }) query: ListInvoicesQuery,
  ): Promise<Page<InvoiceView>> {
    return this.invoices.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mostra uma cobrança com itens e histórico' })
  @ApiOkResponse({ standardSchema: invoiceDetailSchema })
  @ApiNotFoundResponse({ description: 'Cobrança não encontrada' })
  get(@Param('id', { schema: idSchema }) id: string): Promise<InvoiceDetailView> {
    return this.invoices.get(id);
  }

  @Post()
  @Roles('administrator', 'operator')
  @ApiOperation({ summary: 'Cria uma cobrança; o total vem dos preços no banco' })
  @ApiCreatedResponse({ standardSchema: invoiceDetailSchema })
  @ApiBadRequestResponse({ description: 'Dados inválidos, cliente arquivado ou produto inativo' })
  create(
    @Body({ schema: createInvoiceSchema }) input: CreateInvoiceInput,
    @CurrentUser() user: PublicUser,
  ): Promise<InvoiceDetailView> {
    return this.invoices.create(input, user.id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('administrator', 'operator')
  @ApiOperation({ summary: 'Cancela uma cobrança em aberto (administrator e operator)' })
  @ApiOkResponse({ standardSchema: invoiceDetailSchema })
  @ApiNotFoundResponse({ description: 'Cobrança não encontrada' })
  @ApiConflictResponse({ description: 'A cobrança já foi paga ou cancelada' })
  cancel(
    @Param('id', { schema: idSchema }) id: string,
    @CurrentUser() user: PublicUser,
  ): Promise<InvoiceDetailView> {
    return this.invoices.cancel(id, user.id);
  }
}
