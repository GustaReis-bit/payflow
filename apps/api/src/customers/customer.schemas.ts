import { z } from 'zod';
import { pageOf, pageSchema, searchSchema } from '../common/pagination.js';
import { isValidDocument, normalizeDocument } from './document.js';

const fields = {
  name: z.string('Informe o nome').trim().min(2, 'Informe o nome').max(150, 'Nome longo demais'),
  email: z
    .string('Informe o e-mail')
    .trim()
    .toLowerCase()
    .max(254, 'E-mail longo demais')
    .pipe(z.email('Informe um e-mail válido')),
  phone: z
    .string()
    .trim()
    .regex(/^(\+?[\d\s()-]{8,20})?$/, 'Informe um telefone válido'),
  document: z
    .string('Informe o CPF ou CNPJ')
    .max(30, 'Informe um CPF ou CNPJ válido')
    .transform(normalizeDocument)
    .refine(isValidDocument, 'Informe um CPF ou CNPJ válido'),
};

export const createCustomerSchema = z.object({ ...fields, phone: fields.phone.default('') });

export const updateCustomerSchema = z
  .object({ ...fields, archived: z.boolean('Valor inválido') })
  .partial()
  .refine((data) => Object.values(data).some((v) => v !== undefined), 'Informe o que alterar');

export const listCustomersSchema = z.object({
  page: pageSchema,
  search: searchSchema,
  archived: z.enum(['true', 'false'], 'Valor inválido').default('false'),
});

export const customerSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  document: z.string().nullable().meta({ description: 'Mascarado: só os últimos dígitos' }),
  archived: z.boolean(),
  createdAt: z.iso.datetime(),
});
export const customerPageSchema = pageOf(customerSchema);

export type CreateCustomerInput = z.output<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.output<typeof updateCustomerSchema>;
export type ListCustomersQuery = z.output<typeof listCustomersSchema>;
export type CustomerView = z.output<typeof customerSchema>;
