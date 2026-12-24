import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Roles } from '../auth/access.js';
import { idSchema, type Page } from '../common/pagination.js';
import { PaymentsService } from '../payments/payments.service.js';
import type { PublicUser } from '../users/user.schemas.js';
import {
  createInvoiceSchema,
  exportInvoicesSchema,
  invoiceDetailSchema,
  invoicePageSchema,
  listInvoicesSchema,
  type CreateInvoiceInput,
  type ExportInvoicesQuery,
  type InvoiceDetailView,
  type InvoiceView,
  type ListInvoicesQuery,
} from './invoice.schemas.js';
import { InvoicesService } from './invoices.service.js';

@ApiTags('invoices')
@ApiBearerAuth()
@Controller('invoices')
export class InvoicesController {
  constructor(
    private readonly invoices: InvoicesService,
    private readonly payments: PaymentsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista cobranças, com filtro por situação e cliente' })
  @ApiOkResponse({ standardSchema: invoicePageSchema })
  list(
    @Query({ schema: listInvoicesSchema }) query: ListInvoicesQuery,
  ): Promise<Page<InvoiceView>> {
    return this.invoices.list(query);
  }

  // Antes de ':id', para "export.csv" não ser lido como um id.
  @Get('export.csv')
  @Roles('administrator', 'operator')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="cobrancas.csv"')
  @ApiOperation({ summary: 'Exporta as cobranças filtradas em CSV (até 10 mil linhas)' })
  @ApiProduces('text/csv')
  @ApiOkResponse({ description: 'Planilha com ponto e vírgula, no padrão do Excel em português' })
  exportCsv(@Query({ schema: exportInvoicesSchema }) query: ExportInvoicesQuery): Promise<string> {
    return this.invoices.exportCsv(query);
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

  @Post(':id/pix')
  @HttpCode(200)
  @Roles('administrator', 'operator')
  @ApiOperation({ summary: 'Gera o PIX de teste da cobrança, ou mantém o que está aberto' })
  @ApiOkResponse({ standardSchema: invoiceDetailSchema })
  @ApiNotFoundResponse({ description: 'Cobrança não encontrada' })
  @ApiConflictResponse({ description: 'A cobrança não está mais em aberto' })
  @ApiBadGatewayResponse({ description: 'O Mercado Pago recusou ou não respondeu' })
  @ApiServiceUnavailableResponse({ description: 'O PIX não foi configurado' })
  async createPix(
    @Param('id', { schema: idSchema }) id: string,
    @CurrentUser() user: PublicUser,
  ): Promise<InvoiceDetailView> {
    await this.payments.createPix(id, user.id);
    return this.invoices.get(id);
  }

  @Post(':id/pix/refresh')
  @HttpCode(200)
  @Roles('administrator', 'operator')
  @ApiOperation({ summary: 'Consulta o Mercado Pago e atualiza a situação do PIX aberto' })
  @ApiOkResponse({ standardSchema: invoiceDetailSchema })
  @ApiNotFoundResponse({ description: 'Cobrança não encontrada' })
  @ApiBadGatewayResponse({ description: 'O Mercado Pago não respondeu' })
  async refreshPix(@Param('id', { schema: idSchema }) id: string): Promise<InvoiceDetailView> {
    await this.payments.refresh(id);
    return this.invoices.get(id);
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
