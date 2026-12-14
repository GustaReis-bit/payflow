import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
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
  createCustomerSchema,
  customerPageSchema,
  customerSchema,
  listCustomersSchema,
  updateCustomerSchema,
  type CreateCustomerInput,
  type CustomerView,
  type ListCustomersQuery,
  type UpdateCustomerInput,
} from './customer.schemas.js';
import { CustomersService } from './customers.service.js';

@ApiTags('customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @ApiOperation({ summary: 'Lista clientes, com busca por nome ou e-mail' })
  @ApiOkResponse({ standardSchema: customerPageSchema })
  list(
    @Query({ schema: listCustomersSchema }) query: ListCustomersQuery,
  ): Promise<Page<CustomerView>> {
    return this.customers.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mostra um cliente' })
  @ApiOkResponse({ standardSchema: customerSchema })
  @ApiNotFoundResponse({ description: 'Cliente não encontrado' })
  get(@Param('id', { schema: idSchema }) id: string): Promise<CustomerView> {
    return this.customers.get(id);
  }

  @Post()
  @Roles('administrator', 'operator')
  @ApiOperation({ summary: 'Cadastra um cliente (administrator e operator)' })
  @ApiCreatedResponse({ standardSchema: customerSchema })
  create(
    @Body({ schema: createCustomerSchema }) input: CreateCustomerInput,
    @CurrentUser() user: PublicUser,
  ): Promise<CustomerView> {
    return this.customers.create(input, user.id);
  }

  @Patch(':id')
  @Roles('administrator', 'operator')
  @ApiOperation({ summary: 'Altera, arquiva ou reativa um cliente (administrator e operator)' })
  @ApiOkResponse({ standardSchema: customerSchema })
  @ApiNotFoundResponse({ description: 'Cliente não encontrado' })
  update(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateCustomerSchema }) input: UpdateCustomerInput,
    @CurrentUser() user: PublicUser,
  ): Promise<CustomerView> {
    return this.customers.update(id, input, user.id);
  }
}
