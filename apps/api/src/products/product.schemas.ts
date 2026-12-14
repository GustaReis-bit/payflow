import { z } from 'zod';
import { pageOf, pageSchema, searchSchema } from '../common/pagination.js';
import { ProductStatus } from '../generated/prisma/enums.js';

const fields = {
  name: z.string('Informe o nome').trim().min(2, 'Informe o nome').max(150, 'Nome longo demais'),
  description: z.string().trim().max(500, 'Use no máximo 500 caracteres'),
  priceCents: z
    .int('Informe o preço em centavos')
    .min(1, 'O preço precisa ser maior que zero')
    .max(100_000_000, 'O preço máximo é R$ 1.000.000,00'),
};

export const createProductSchema = z.object({
  ...fields,
  description: fields.description.default(''),
});

export const updateProductSchema = z
  .object({ ...fields, status: z.enum(ProductStatus, 'Situação inválida') })
  .partial()
  .refine((data) => Object.values(data).some((v) => v !== undefined), 'Informe o que alterar');

export const listProductsSchema = z.object({
  page: pageSchema,
  search: searchSchema,
  status: z.enum(ProductStatus, 'Situação inválida').default('active'),
});

export const productSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  priceCents: z.int(),
  currency: z.string(),
  status: z.enum(ProductStatus),
  createdAt: z.iso.datetime(),
});
export const productPageSchema = pageOf(productSchema);

export type CreateProductInput = z.output<typeof createProductSchema>;
export type UpdateProductInput = z.output<typeof updateProductSchema>;
export type ListProductsQuery = z.output<typeof listProductsSchema>;
export type ProductView = z.output<typeof productSchema>;
