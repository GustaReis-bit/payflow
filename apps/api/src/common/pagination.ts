import { z } from 'zod';

export const PAGE_SIZE = 20;

export const pageSchema = z.coerce
  .number('Página inválida')
  .int('Página inválida')
  .min(1, 'Página inválida')
  .max(100_000, 'Página inválida')
  .default(1);

export const searchSchema = z.string().trim().max(100, 'Busca longa demais').default('');

export const idSchema = z.uuid('Identificador inválido');

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), total: z.int(), page: z.int(), pageSize: z.int() });

export const pageArgs = (page: number) => ({ skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });
