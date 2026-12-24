import { z } from 'zod';
import { today } from '../common/dates.js';
import { PaymentStatus } from '../generated/prisma/enums.js';
import { idSchema, pageOf, pageSchema } from '../common/pagination.js';

const displayStatus = z.enum(['pending', 'overdue', 'paid', 'canceled'], 'Situação inválida');
export type DisplayStatus = z.output<typeof displayStatus>;

export const createInvoiceSchema = z.object({
  customerId: z.uuid('Escolha um cliente'),
  dueAt: z.iso
    .date('Informe o vencimento')
    .refine((day) => day >= today(), 'O vencimento não pode estar no passado')
    .refine((day) => day <= '2100-12-31', 'Vencimento distante demais'),
  // O preço não é aceito aqui de propósito: ele vem sempre do banco.
  items: z
    .array(
      z.object({
        productId: z.uuid('Escolha um produto'),
        quantity: z
          .int('Quantidade inválida')
          .min(1, 'A quantidade mínima é 1')
          .max(1000, 'A quantidade máxima é 1.000'),
      }),
      'Adicione pelo menos um produto',
    )
    .min(1, 'Adicione pelo menos um produto')
    .max(50, 'Use no máximo 50 produtos')
    .refine(
      (items) => new Set(items.map((item) => item.productId)).size === items.length,
      'Cada produto só pode aparecer uma vez',
    ),
});

export const listInvoicesSchema = z.object({
  page: pageSchema,
  status: displayStatus.optional(),
  customerId: idSchema.optional(),
});

export const exportInvoicesSchema = listInvoicesSchema.omit({ page: true });
export type ExportInvoicesQuery = z.output<typeof exportInvoicesSchema>;

export const invoiceSchema = z.object({
  id: z.uuid(),
  number: z.int(),
  customer: z.object({ id: z.uuid(), name: z.string() }),
  amountCents: z.int(),
  currency: z.string(),
  status: displayStatus,
  dueAt: z.iso.date(),
  createdAt: z.iso.datetime(),
});
export const invoicePageSchema = pageOf(invoiceSchema);

export const invoiceDetailSchema = invoiceSchema.extend({
  items: z.array(
    z.object({
      productId: z.uuid(),
      name: z.string(),
      unitPriceCents: z.int(),
      quantity: z.int(),
    }),
  ),
  /** O PIX mais recente da cobrança. */
  pix: z
    .object({
      status: z.enum(PaymentStatus),
      qrCode: z.string().nullable().meta({ description: 'Só enquanto o PIX está aberto' }),
      expiresAt: z.iso.datetime().nullable(),
    })
    .nullable(),
  history: z.array(
    z.object({
      id: z.uuid(),
      action: z.string(),
      actorName: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
});

export type CreateInvoiceInput = z.output<typeof createInvoiceSchema>;
export type ListInvoicesQuery = z.output<typeof listInvoicesSchema>;
export type InvoiceView = z.output<typeof invoiceSchema>;
export type InvoiceDetailView = z.output<typeof invoiceDetailSchema>;
