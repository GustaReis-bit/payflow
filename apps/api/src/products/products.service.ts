import { Injectable, NotFoundException } from '@nestjs/common';
import { recordAudit } from '../audit/audit.js';
import { PAGE_SIZE, pageArgs, type Page } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma, Product } from '../generated/prisma/client.js';
import type {
  CreateProductInput,
  ListProductsQuery,
  ProductView,
  UpdateProductInput,
} from './product.schemas.js';

/** Os limites de preço e quantidade mantêm os centavos dentro do inteiro seguro do JSON. */
const toView = (product: Product): ProductView => ({
  id: product.id,
  name: product.name,
  description: product.description,
  priceCents: Number(product.priceCents),
  currency: product.currency,
  status: product.status,
  createdAt: product.createdAt.toISOString(),
});

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async list({ page, search, status }: ListProductsQuery): Promise<Page<ProductView>> {
    const where: Prisma.ProductWhereInput = {
      status,
      name: { contains: search, mode: 'insensitive' },
    };
    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(page),
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items: products.map(toView), total, page, pageSize: PAGE_SIZE };
  }

  async create(input: CreateProductInput, actorUserId: string): Promise<ProductView> {
    const product = await this.prisma.$transaction(async (tx) => {
      const created = await tx.product.create({ data: input });
      await recordAudit(tx, {
        actorUserId,
        action: 'product.created',
        targetId: created.id,
        metadata: { priceCents: input.priceCents },
      });
      return created;
    });
    return toView(product);
  }

  async update(id: string, input: UpdateProductInput, actorUserId: string): Promise<ProductView> {
    const product = await this.prisma.$transaction(async (tx) => {
      const current = await tx.product.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Produto não encontrado');
      const updated = await tx.product.update({ where: { id }, data: input });
      await recordAudit(tx, {
        actorUserId,
        action: 'product.updated',
        targetId: id,
        metadata: {
          fields: Object.keys(input),
          priceCents: { from: Number(current.priceCents), to: Number(updated.priceCents) },
        },
      });
      return updated;
    });
    return toView(product);
  }
}
