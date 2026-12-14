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
  createProductSchema,
  listProductsSchema,
  productPageSchema,
  productSchema,
  updateProductSchema,
  type CreateProductInput,
  type ListProductsQuery,
  type ProductView,
  type UpdateProductInput,
} from './product.schemas.js';
import { ProductsService } from './products.service.js';

@ApiTags('products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista produtos, com busca por nome' })
  @ApiOkResponse({ standardSchema: productPageSchema })
  list(
    @Query({ schema: listProductsSchema }) query: ListProductsQuery,
  ): Promise<Page<ProductView>> {
    return this.products.list(query);
  }

  @Post()
  @Roles('administrator', 'operator')
  @ApiOperation({ summary: 'Cadastra um produto (administrator e operator)' })
  @ApiCreatedResponse({ standardSchema: productSchema })
  create(
    @Body({ schema: createProductSchema }) input: CreateProductInput,
    @CurrentUser() user: PublicUser,
  ): Promise<ProductView> {
    return this.products.create(input, user.id);
  }

  @Patch(':id')
  @Roles('administrator', 'operator')
  @ApiOperation({ summary: 'Altera ou desativa um produto (administrator e operator)' })
  @ApiOkResponse({ standardSchema: productSchema })
  @ApiNotFoundResponse({ description: 'Produto não encontrado' })
  update(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateProductSchema }) input: UpdateProductInput,
    @CurrentUser() user: PublicUser,
  ): Promise<ProductView> {
    return this.products.update(id, input, user.id);
  }
}
